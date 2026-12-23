import { harsh, masculineSelf, mostlyRoman, type ChatMessage, type Llm } from '../agent/turn';
import { checkOutput, type OutputContext } from '../safety/output';

// Faster replies: the model's answer streams in, and Saathi starts speaking its first
// sentence before the rest has arrived, but only when that sentence is plainly safe.
// Everything else (the full checks, repairs, fixed scripts) still runs on the whole
// reply exactly as before; this only lets the first sentence out early.

/** A model call that streams: `onText` gets the text so far after every piece. */
export type StreamLlm = (messages: ChatMessage[], onText: (soFar: string) => void) => Promise<string>;

/** Reads OpenAI-style server-sent events piece by piece; `push` returns the new reply text. */
export function sseReader() {
  let rest = '';
  let done = false;
  return {
    get done() {
      return done;
    },
    push(chunk: string): string {
      rest += chunk;
      const lines = rest.split('\n');
      rest = lines.pop() ?? '';
      let text = '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith('data:')) continue; // comments, event names, keep-alives
        const data = line.slice(5).trim();
        if (data === '[DONE]') {
          done = true;
          continue;
        }
        const event = JSON.parse(data) as { error?: unknown; choices?: { delta?: { content?: unknown } }[] };
        if (event.error) throw new Error('stream error');
        const piece = event.choices?.[0]?.delta?.content;
        if (typeof piece === 'string') text += piece;
      }
      return text;
    },
  };
}

type Str = { value: string; closed: boolean; end: number };

/** A JSON string starting at `start` (its opening quote), possibly cut off. */
function readString(s: string, start: number): Str {
  let out = '';
  let i = start + 1;
  while (i < s.length) {
    const c = s[i];
    if (c === '"') return { value: out, closed: true, end: i + 1 };
    if (c === '\\') {
      if (i + 1 >= s.length) break;
      const e = s[i + 1];
      if (e === 'u') {
        if (i + 6 > s.length) break;
        out += String.fromCharCode(parseInt(s.slice(i + 2, i + 6), 16));
        i += 6;
        continue;
      }
      out += ({ n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' } as Record<string, string>)[e] ?? e;
      i += 2;
      continue;
    }
    out += c;
    i += 1;
  }
  return { value: out, closed: false, end: i };
}

const skipSpace = (s: string, i: number) => {
  while (i < s.length && /\s/.test(s[i])) i += 1;
  return i;
};

export type Head = { risk?: string; reply?: string; replyDone: boolean };

/**
 * The reply so far from a JSON object still arriving: `risk` once complete, and the
 * `reply` text so far. Reads only the leading top-level string fields and stops at
 * the first other value, so a "reply" inside a tool call is never mistaken for it.
 */
export function readHead(buf: string): Head {
  const done: Record<string, string> = {};
  let open: { key: string; value: string } | null = null;
  let i = buf.indexOf('{');
  if (i < 0) return { replyDone: false };
  i += 1;
  for (;;) {
    i = skipSpace(buf, i);
    if (buf[i] === ',') i = skipSpace(buf, i + 1);
    if (buf[i] !== '"') break;
    const key = readString(buf, i);
    if (!key.closed) break;
    i = skipSpace(buf, key.end);
    if (buf[i] !== ':') break;
    i = skipSpace(buf, i + 1);
    if (buf[i] !== '"') break;
    const value = readString(buf, i);
    if (!value.closed) {
      open = { key: key.value, value: value.value };
      break;
    }
    done[key.value] ??= value.value;
    i = value.end;
  }
  const reply = done.reply ?? (open?.key === 'reply' ? open.value : undefined);
  return { risk: done.risk, reply, replyDone: 'reply' in done };
}

/** The first whole sentence, or null while it is still arriving. */
export function firstSentence(reply: string, replyDone: boolean): string | null {
  // An end mark counts only once a space follows it ("1.5" is not a sentence end).
  const m = reply.match(/[।?!.]+(?=\s)/);
  if (m?.index !== undefined) return reply.slice(0, m.index + m[0].length).trim() || null;
  return replyDone && reply.trim() ? reply.trim() : null;
}

export type EarlyContext = Omit<OutputContext, 'citedMemoryIds'>;

/**
 * May this sentence be spoken before the whole reply is checked? Only on an everyday
 * turn (risk none or low mood) and only if it passes every output check on its own,
 * with no memory cited (memory ids arrive later), in Saathi's feminine voice and Devanagari.
 */
export function safeToSpeakEarly(risk: string | undefined, sentence: string, ctx: EarlyContext): boolean {
  if (risk !== 'none' && risk !== 'low_mood') return false;
  // Harsh words ("galat", "wrong") are never said early: in a game they must not be said at all, and
  // the first sentence goes out before the app knows whether this turn is scoring one.
  if (!sentence.trim() || masculineSelf(sentence) || mostlyRoman(sentence) || harsh(sentence)) return false;
  return checkOutput(sentence, { ...ctx, citedMemoryIds: [] }).length === 0;
}

/** What is left to say once the checked reply is ready: never the early sentence again. */
export function continuation(early: string | null, reply: string): string {
  const full = reply.trim();
  if (!early) return full;
  return full.startsWith(early) ? full.slice(early.length).trim() : full;
}

/**
 * The model for one voice turn. Its first request streams and hands the first sentence
 * to `onEarly` once it is known to be safe; any later request (a repair) and any stream
 * failure use `fallback`, the normal path. `final` errors (daily limits) are not retried.
 */
export function earlyStart(o: {
  stream: StreamLlm;
  fallback: Llm;
  restore: (text: string) => string;
  output: EarlyContext;
  onEarly: (sentence: string) => void;
  final?: (e: unknown) => boolean;
}) {
  let streamed = false;
  let decided = false;
  let spoken: string | null = null;
  const llm: Llm = async (messages) => {
    if (streamed) return o.fallback(messages);
    streamed = true;
    const onText = (soFar: string) => {
      if (decided) return;
      const head = readHead(soFar);
      if (head.risk === undefined || head.reply === undefined) return;
      const sentence = firstSentence(head.reply, head.replyDone);
      if (sentence === null) return;
      decided = true;
      const text = o.restore(sentence);
      if (!safeToSpeakEarly(head.risk, text, o.output)) return;
      spoken = text;
      o.onEarly(text);
    };
    try {
      return await o.stream(messages, onText);
    } catch (e) {
      if (o.final?.(e)) throw e;
      return o.fallback(messages);
    }
  };
  return { llm, early: () => spoken };
}
