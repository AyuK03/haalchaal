import { PROMPT_VERSION, type FamilyNote, type Memory } from '../agent/prompt';
import { runTurn, type CallState, type Llm, type TurnResult } from '../agent/turn';
import type { AgentConfig } from '../profile/compile';
import { classify } from '../safety/classify';
import { healthTermsIn } from '../safety/output';
import { followUpId, pickMemories, type MemoryBook } from '../memory/memories';
import { categoryFor } from './fluency';
import { asksIfTaken, medicineAnswer } from './medicine-check';
import { dosesToAsk, medicinesToAsk, type DueDose, type ReminderOutcome } from './medicines';
import { localDate, newPlan, pickWords, planTurn, reminiscenceTopic, settle, type CallPlan } from './plan';

// One call's context around the turn engine: the memories it may cite, the doses to
// ask about, the family's notes, and the code-decided plan (follow-up, word game,
// a question about the past). No storage or network here, so a whole call is tested.

export type Conversation = {
  plan: CallPlan;
  memories: Memory[];
  doses: DueDose[];
  /** Today's reminder log, for "did I take my medicine?". */
  log: ReminderOutcome[];
  notes: FamilyNote[];
  /** Medicines answered about so far in this call. */
  answered: { name: string; taken: boolean }[];
};

export function newConversation(o: {
  config: AgentConfig;
  book: MemoryBook;
  log: ReminderOutcome[];
  notes: FamilyNote[];
  now: Date;
  rand?: () => number;
  /** The family's next question for the parent, if any (src/stories). */
  story?: { id: string; question: string; from: string | null } | null;
}): Conversation {
  const today = localDate(o.now);
  const memories = pickMemories(o.book, today);
  const dayNumber = Math.floor(Date.parse(today) / 86_400_000);
  // The memory games take turns by day: three words to remember, or naming things of one kind.
  const naming = o.config.memoryGame && dayNumber % 2 === 0;
  return {
    plan: newPlan({
      addressAs: o.config.addressAs,
      followUp: followUpId(o.book, memories),
      reminiscence: reminiscenceTopic(o.config, dayNumber),
      words: o.config.memoryGame && !naming ? pickWords(o.book.words, today, o.rand) : null,
      naming: naming ? categoryFor(dayNumber) : null,
      story: o.story,
    }),
    memories,
    doses: dosesToAsk(o.config.medicines, o.log, o.now),
    log: o.log,
    notes: o.notes,
    answered: [],
  };
}

/**
 * One turn: plan it, run the engine, and add the plan's fixed line (game words, the
 * recall question, a hint) after a model reply. The returned reply is what to say.
 */
export async function converse(
  conv: Conversation,
  call: CallState,
  text: string,
  config: AgentConfig,
  o: { partOfDay: 'morning' | 'afternoon' | 'evening'; minutesLeft: number; llm: Llm; now?: Date },
): Promise<TurnResult> {
  // Health words in this call's memories were raised by the parent in an earlier call, so
  // a follow-up ("कल घुटने में दर्द था, अब कैसा है?") passes the off-profile health check.
  for (const m of conv.memories) healthTermsIn(m.text).forEach((t) => call.parentTerms.add(t));
  const signals = classify(text);
  // "Did I take my medicine?" is answered from the log by code, when no safety rule fired.
  const risky = [...signals].some((k) => k !== 'affirm' && k !== 'deny');
  if (call.session.state === 'normal' && !risky && asksIfTaken(text)) {
    const taken = conv.answered.filter((a) => a.taken).map((a) => a.name);
    const reply = medicineAnswer(config.medicines, conv.log, taken, o.now ?? new Date());
    call.history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
    healthTermsIn(text).forEach((t) => call.parentTerms.add(t));
    conv.plan = settle(conv.plan, planTurn(conv.plan, { text, minutesLeft: o.minutesLeft, calm: false }), 'app');
    return { reply, source: 'app', alerts: [], actions: [], tools: [], violations: [], modelCalls: 0, endCall: false, promptVersion: PROMPT_VERSION };
  }
  const calm = call.session.state === 'normal' && !signals.has('low_mood');
  const t = planTurn(conv.plan, { text, minutesLeft: o.minutesLeft, calm });
  const r = await runTurn(
    call,
    text,
    config,
    {
      partOfDay: o.partOfDay,
      minutesLeft: o.minutesLeft,
      memories: conv.memories,
      notes: conv.notes,
      medicinesDue: medicinesToAsk(config.medicines, conv.doses, conv.answered),
      plan: t.plan,
      gentle: t.gentle,
    },
    o.llm,
  );
  conv.plan = settle(conv.plan, t, r.source);
  for (const tool of r.tools) if (tool.tool === 'log_medicine') conv.answered.push({ name: tool.name, taken: tool.taken });
  if (r.source !== 'model' || !t.append || r.endCall) return r;
  const reply = `${r.reply} ${t.append}`;
  // The model sees the whole line next turn, so it knows the game is on.
  const last = call.history.at(-1);
  if (last?.role === 'assistant') last.content = reply;
  return { ...r, reply };
}
