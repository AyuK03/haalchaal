// How big Saathi's prompt is, how much of it a provider can serve from its cache, and
// roughly how many tokens a typical 5-minute call uses. Builds the real prompt from
// src/agent/prompt.ts for the sample profile the tests use. Estimates only: the pilot's
// measured numbers come from the provider, per parent per day (elder_usage).
// `node scripts/token-budget.mjs` (Node 23.6 or later: it reads the TypeScript directly)
import { registerHooks } from 'node:module';

// The app's imports leave out ".ts"; add it back for Node. Its notice that the files
// are not marked as ES modules is noise here.
process.removeAllListeners('warning');
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith('.') && !spec.endsWith('.ts')) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});

const { buildSystemPrompt, buildTurnNote, PROMPT_VERSION } = await import('../src/agent/prompt.ts');
const { compileProfile } = await import('../src/profile/compile.ts');
const { summaryMessages } = await import('../src/call/summarise.ts');

// Assumptions, all printed below.
const CHARS_PER_TOKEN = { latin: 4, devanagari: 3 }; // English prose; Hindi script splits finer
const TURNS = 10; // parent turns in 5 minutes: about one every 30 seconds with Saathi's reply
const MODEL_CALLS_PER_TURN = 1.1; // about one turn in ten needs one rewrite (a repair)
const COMPLETION = 150; // tokens per reply: short reasoning (effort low) plus the JSON answer
const SUMMARY_COMPLETION = 200;
const PARENT_LINE = 'aaj subah park gayi thi, Mrs Verma se mili, thoda ghutne me dard tha'; // Hinglish in Roman letters
const SAATHI_LINE = 'वाह अम्मा, पार्क जाकर अच्छा लगा होगा! मिसेज़ वर्मा से क्या बातें हुईं?';

const tokens = (s) => {
  const deva = (s.match(/[\u0900-\u097F]/g) ?? []).length;
  return Math.round(deva / CHARS_PER_TOKEN.devanagari + (s.length - deva) / CHARS_PER_TOKEN.latin);
};

const config = compileProfile({
  elder: { name: 'Kamla Devi', addressAs: 'Amma' },
  people: [{ name: 'Rohit', relation: 'beta' }],
  interests: ['cricket'],
  medicines: [{ name: 'Metformin', dose: '1 goli nashte ke baad', times: ['08:00'], forCondition: 'diabetes' }],
});
const memories = [{ id: 'm1', text: 'Knee pain yesterday', date: '2026-12-19', followUp: true }];
const notes = [{ from: 'Rohit', text: 'Amma, Sunday ko aaunga.' }];
const system = buildSystemPrompt(config, { memories, notes });
const rules = system.slice(0, system.indexOf('\nPROFILE:'));
const note = buildTurnNote(config, {
  partOfDay: 'morning',
  minutesLeft: 4,
  memories,
  notes,
  medicinesDue: config.medicines,
  mode: 'normal',
  plan: ['In this reply, after responding to what they said, ask one warm question about a happy memory from the past connected to their love of cricket. Only one question.'],
});
const user = tokens(PARENT_LINE);
const assistant = tokens(JSON.stringify({ risk: 'none', reply: SAATHI_LINE, cited_memory_ids: [], tools: [], end_call: false }));

let prompt = 0;
let cached = 0;
for (let t = 1; t <= TURNS; t++) {
  const before = tokens(system) + (t - 1) * (user + assistant); // the same bytes as last turn's request
  prompt += before + user + tokens(note);
  cached += t === 1 ? tokens(rules) : before; // the first turn reuses only the shared rules, if another call warmed them
}
const calls = MODEL_CALLS_PER_TURN;
const lines = Array.from({ length: TURNS }, () => [
  { who: 'parent', text: PARENT_LINE },
  { who: 'saathi', text: SAATHI_LINE },
]).flat();
const summary = summaryMessages('Amma', lines).reduce((n, m) => n + tokens(m.content), 0);
const callPrompt = Math.round(prompt * calls) + summary;
const callCached = Math.round(cached * calls);
const callCompletion = Math.round(TURNS * calls * COMPLETION) + SUMMARY_COMPLETION;
const pct = (a, b) => `${Math.round((100 * a) / b)}%`;
const row = (label, s) => `  ${label.padEnd(36)} ${String(s.length).padStart(6)} chars  ~${String(tokens(s)).padStart(5)} tokens`;

console.log(`Saathi prompt ${PROMPT_VERSION}, sample profile (Kamla Devi "Amma", Rohit, cricket, Metformin, 1 memory, 1 note)
Tokens are estimated at ${CHARS_PER_TOKEN.latin} characters per token for Latin text and ${CHARS_PER_TOKEN.devanagari} for Devanagari.

What one turn sends
${row('rules (same for every parent)', rules)}
${row('profile and call data', system.slice(rules.length))}
${row('system prompt, total', system)}
${row('per-turn note (typical)', note)}
  cacheable on every turn: the whole system prompt, ${pct(tokens(system), tokens(system) + tokens(note))} of system + note

A typical 5-minute call (assumptions)
  ${TURNS} parent turns; ${calls} model calls per turn (some replies are rewritten once)
  parent line ~${user} tokens, Saathi's reply in its JSON shape ~${assistant} tokens
  ${COMPLETION} completion tokens per reply (reasoning effort low), ${SUMMARY_COMPLETION} for the end-of-call summary
  history: every exchange so far (a 5-minute call stays under the 12-exchange cap)
  cached: on turn 1 the shared rules, later the system prompt and all earlier exchanges,
          if the provider still holds them (not guaranteed; providers keep a prefix for minutes)

  prompt tokens        ~${callPrompt} (summary call ~${summary} of them)
  of which cacheable   ~${callCached} (${pct(callCached, callPrompt)})
  completion tokens    ~${callCompletion}
  total                ~${callPrompt + callCompletion} tokens per call`);
