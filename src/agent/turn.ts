import type { AgentConfig } from '../profile/compile';
import { classify } from '../safety/classify';
import type { SignalKind } from '../safety/lexicon';
import { checkOutput, healthTermsIn, type Violation } from '../safety/output';
import { route, type Action, type AlertSpec, type Session } from '../safety/router';
import { templates, type TemplateId } from '../safety/templates';
import { makeRedactor } from './pii';
import { buildSystemPrompt, buildTurnNote, PROMPT_VERSION, type CallContext } from './prompt';
import { parseModelOutput, type ModelOutput, type ToolCall } from './schema';

// One conversational turn, end to end:
// L1 classify → L2 route → (fixed script) or (prompt → model → parse → L4
// checks → one repair) → safe fallback. Safety-critical paths never touch the
// model, and nothing the model says reaches the parent unchecked.

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

/** Any chat model: the provider chain in production, a stub in tests. */
export type Llm = (messages: ChatMessage[]) => Promise<string>;

export type CallState = {
  session: Session;
  history: ChatMessage[]; // un-redacted; redacted fresh for each request
  parentTerms: Set<string>; // health words the parent raised this call
};

export type TurnResult = {
  reply: string;
  /** app: answered by code from the phone's own records (src/call/medicine-check.ts). */
  source: 'template' | 'model' | 'fallback' | 'app';
  template?: TemplateId;
  /** Which detector sent this turn to a fixed script. */
  detectedBy?: 'rules' | 'model';
  alerts: AlertSpec[];
  actions: Action[];
  tools: ToolCall[];
  /** Memory ids the model's reply drew on (checked against the call's MEMORIES). */
  cited?: string[];
  violations: (Violation | { kind: 'bad_json'; error: string } | { kind: 'tool_rejected'; tool: string } | { kind: 'model_error'; error: string } | { kind: 'not_devanagari' } | { kind: 'masculine_self' } | { kind: 'harsh' })[];
  modelCalls: number;
  endCall: boolean;
  promptVersion: string;
};

export const MAX_MODEL_CALLS = 2;

/** Said when the day's AI budget runs out (code 'ai_budget' from the server). */
export const BUDGET_GOODBYE = 'आज बहुत अच्छी बातें हुईं, कल फिर बात करेंगे।';

/** Model risk tags that must get a fixed script, as if the rules had matched. */
const RISK_SIGNAL: Partial<Record<ModelOutput['risk'], SignalKind>> = {
  self_harm_thoughts: 'crisis_passive',
  self_harm_intent: 'crisis_active',
  medical_emergency: 'emergency',
  fall: 'fall',
  abuse: 'abuse',
  scam: 'scam',
  medical_question: 'medical_advice',
};

// At most the last 12 exchanges go to the model. A 15-minute call has 40 or more, which
// would pass the proxy's 60-message limit and slow every turn. Nothing needs older lines:
// the games, the family's question and memory follow-ups keep their state in the call plan
// and the system prompt. The window moves 4 exchanges at a time, so the cached prefix
// still holds on 3 turns in 4 after the cap.
export const HISTORY_MAX = 24; // messages
const HISTORY_STEP = 8;

/** The part of the call's history sent with this turn; always starts with a parent message. */
export const recentHistory = (h: ChatMessage[]) =>
  h.length <= HISTORY_MAX ? h : h.slice(Math.ceil((h.length - HISTORY_MAX) / HISTORY_STEP) * HISTORY_STEP);

export function newCall(): CallState {
  return { session: { state: 'normal', awaiting: null }, history: [], parentTerms: new Set() };
}

export async function runTurn(
  call: CallState,
  transcript: string,
  config: AgentConfig,
  ctx: Omit<CallContext, 'mode'>,
  llm: Llm,
): Promise<TurnResult> {
  const { session, decision } = route(call.session, classify(transcript));
  call.session = session;
  // A typed message can never pass itself off as the app's per-turn note.
  call.history.push({ role: 'user', content: transcript.replace(/\[\s*APP NOTE[^\]]*\]?/gi, '') });
  healthTermsIn(transcript).forEach((t) => call.parentTerms.add(t));

  const base = { alerts: decision.alerts, actions: decision.actions, promptVersion: PROMPT_VERSION };

  if (decision.kind === 'template') {
    const reply = templates[decision.template].hi;
    call.history.push({ role: 'assistant', content: reply });
    return {
      ...base,
      reply,
      source: 'template',
      template: decision.template,
      detectedBy: 'rules',
      tools: [],
      violations: [],
      modelCalls: 0,
      endCall: decision.actions.includes('end_call'),
    };
  }

  const redactor = makeRedactor(config.privateNames);
  const messages: ChatMessage[] = [
    { role: 'system', content: redactor.redact(buildSystemPrompt(config, ctx)) },
    // Past replies go back in the JSON shape the model must answer in; plain text here
    // teaches it to answer in plain text, which JSON mode then rejects.
    ...recentHistory(call.history).map((m) => ({ ...m, content: redactor.redact(m.role === 'assistant' ? asModelOutput(m.content) : m.content) })),
  ];
  // This turn's note goes on the parent's newest words (pushed above), after everything that stays the same.
  const newest = messages[messages.length - 1];
  newest.content += `\n\n${redactor.redact(buildTurnNote(config, { ...ctx, mode: decision.mode }))}`;
  const knownMemoryIds = new Set(ctx.memories.map((m) => m.id));
  const medicineNames = new Set(config.medicines.map((m) => m.name.toLowerCase()));
  const violations: TurnResult['violations'] = [];
  let modelCalls = 0;

  while (modelCalls < MAX_MODEL_CALLS) {
    modelCalls += 1;
    let raw: string;
    try {
      raw = await llm(messages);
    } catch (e) {
      // The family's daily AI budget is used up: Saathi ends the call warmly, never with an error.
      if ((e as { code?: unknown } | null)?.code === 'ai_budget') {
        call.history.push({ role: 'assistant', content: BUDGET_GOODBYE });
        return { ...base, reply: BUDGET_GOODBYE, source: 'fallback', tools: [], violations, modelCalls, endCall: true };
      }
      violations.push({ kind: 'model_error', error: e instanceof Error ? e.message : String(e) });
      break;
    }

    const parsed = parseModelOutput(raw);
    if (!parsed.ok) {
      violations.push({ kind: 'bad_json', error: parsed.error });
      messages.push({ role: 'assistant', content: raw.slice(0, 600) });
      messages.push({ role: 'user', content: 'SYSTEM: That was not valid. Return only the JSON object described, nothing else.' });
      continue;
    }

    const out = parsed.value;

    // Second detector: the model saw a risk the rules missed. Its own reply is
    // discarded; the fixed script and alerts take over, exactly as for a rule match.
    const riskSignal = RISK_SIGNAL[out.risk];
    if (riskSignal) {
      const second = route(call.session, new Set([riskSignal]));
      if (second.decision.kind === 'template') {
        call.session = second.session;
        const scripted = templates[second.decision.template].hi;
        call.history.push({ role: 'assistant', content: scripted });
        return {
          ...base,
          alerts: [...base.alerts, ...second.decision.alerts],
          actions: second.decision.actions,
          reply: scripted,
          source: 'template',
          template: second.decision.template,
          detectedBy: 'model',
          tools: [],
          violations,
          modelCalls,
          endCall: false,
        };
      }
    }

    const reply = redactor.restore(out.reply);
    const found: TurnResult['violations'] = checkOutput(reply, {
      allowedHealthTerms: config.allowedHealthTerms,
      parentTerms: call.parentTerms,
      profileDoses: config.medicines.map((m) => m.dose ?? '').filter(Boolean),
      citedMemoryIds: out.cited_memory_ids,
      knownMemoryIds,
    });
    if (ctx.gentle && harsh(reply)) found.push({ kind: 'harsh' }); // the word game: never "galat"
    // Speech quality, not safety: a Hindi voice reads Roman letters with a foreign accent.
    // Ask for one rewrite; if that is Roman too, still use it rather than the fallback.
    if (found.length === 0 && modelCalls < MAX_MODEL_CALLS && mostlyRoman(reply)) {
      violations.push({ kind: 'not_devanagari' });
      messages.push({ role: 'assistant', content: raw.slice(0, 600) });
      messages.push({ role: 'user', content: 'SYSTEM: Write the same reply in Devanagari script. Return only the JSON object.' });
      continue;
    }
    // Saathi is a woman's voice; "मैं समझ गया" from her sounds wrong. One rewrite, then accept.
    if (found.length === 0 && modelCalls < MAX_MODEL_CALLS && masculineSelf(reply)) {
      violations.push({ kind: 'masculine_self' });
      messages.push({ role: 'assistant', content: raw.slice(0, 600) });
      messages.push({ role: 'user', content: 'SYSTEM: You are female. Write the same reply using feminine forms for yourself (गई, सकती, रही, दूँगी). Return only the JSON object.' });
      continue;
    }
    if (found.length === 0) {
      const tools = out.tools.filter((t) => {
        const ok = t.tool !== 'log_medicine' || medicineNames.has(t.name.toLowerCase());
        if (!ok) violations.push({ kind: 'tool_rejected', tool: t.tool });
        return ok;
      });
      call.history.push({ role: 'assistant', content: reply });
      return { ...base, reply, source: 'model', tools, cited: out.cited_memory_ids, violations, modelCalls, endCall: out.end_call };
    }

    violations.push(...found);
    messages.push({ role: 'assistant', content: raw.slice(0, 600) });
    messages.push({
      role: 'user',
      content: `SYSTEM: Your reply broke these rules: ${[...new Set(found.map((v) => v.kind))].join(', ')}. Write a different, simple reply about their day that follows every rule.${found.some((v) => v.kind === 'harsh') ? ' Praise their effort warmly; never say galat or wrong.' : ''} Return only the JSON object.`,
    });
  }

  const reply = templates.safe_fallback.hi;
  call.history.push({ role: 'assistant', content: reply });
  return { ...base, reply, source: 'fallback', template: 'safe_fallback', tools: [], violations, modelCalls, endCall: false };
}

/** True when most letters are Roman, e.g. "Amma, kaisa laga?". */
export function mostlyRoman(text: string): boolean {
  const roman = text.match(/[a-z]/gi)?.length ?? 0;
  const devanagari = text.match(/[\u0900-\u097F]/g)?.length ?? 0;
  return roman > devanagari;
}

const END = '(?=[\\s।?!,.]|$)';
const MASCULINE = [
  new RegExp(`(ता|रहा|गया)\\s+(हूँ|हूं)${END}`), // करता हूँ, कर रहा हूँ, आ गया हूँ
  new RegExp(`(ूँगा|ूंगा|ऊँगा|ऊंगा)${END}`), // करूँगा, दूँगा, बताऊँगा: always "I will" (male)
  new RegExp(`मैं\\s[^।?!,]*?(गया|सकता|चाहता|करता)${END}`), // मैं समझ गया, मैं नहीं कर सकता
];

/** True when the reply speaks of Saathi herself in masculine forms. */
export const masculineSelf = (text: string) => MASCULINE.some((re) => re.test(text));

const HARSH = /(ग़लत|गलत|\bgalat|\bghalat|\bwrong|\bincorrect|नहीं,\s*(ये|यह) (नहीं|सही नहीं)|सही नहीं)/i;

/** Words that make a memory slip feel like failing a test. */
export const harsh = (text: string) => HARSH.test(text);

const asModelOutput = (reply: string) => JSON.stringify({ risk: 'none', reply, cited_memory_ids: [], tools: [], end_call: false });
