import type { TurnResult } from '../agent/turn';
import type { AlertSpec } from '../safety/router';

// What one conversation with Saathi leaves behind for the family: the check-in
// details the model logged, concerns, a request to call, and any safety alerts.
// Pure, so the summary the family reads is tested.

export type Mood = 'good' | 'okay' | 'low';

export type Line = { who: 'parent' | 'saathi'; text: string };

export type CallRecord = {
  startedAt: number;
  turns: number;
  mood?: Mood;
  outing?: string;
  sleep?: 'good' | 'okay' | 'poor';
  meals?: string;
  people: string[];
  concerns: string[];
  callback: boolean;
  alerts: AlertSpec[];
  /** Medicines the parent answered about in the call (log_medicine). */
  medicines: { name: string; taken: boolean }[];
  /** Words recalled in the memory game (0-3); null or absent when it was not played to the end. */
  recall?: number | null;
  /** Different things named in the naming game; null or absent when it was not played to the end. */
  fluency?: number | null;
  /** What was said, for the end-of-call summary. Kept on the phone; capped. */
  transcript: Line[];
};

export const newRecord = (startedAt: number): CallRecord => ({ startedAt, turns: 0, people: [], concerns: [], callback: false, alerts: [], medicines: [], transcript: [] });

// The model sometimes logs "none" for a day at home; that is not a place.
const NO_OUTING = /^(none|no|nothing|nowhere|n\/a|-|nahi|nahin|nahin gayi|home|stayed home|ghar|ghar par)$/i;
const CALLBACK: AlertSpec = { rule: 'callback_request', audience: 'family', severity: 'info' };
const MAX_LINES = 40;
// Same words as the alert's text, so the Today view shows it once.
const ASKED = 'Asked you to call.';

const add = (list: string[], items: string[], max = 10) => [...new Set([...list, ...items.map((s) => s.trim()).filter(Boolean)])].slice(0, max);

/** The record after one turn, and the alerts this turn raised for the first time. */
export function addTurn(rec: CallRecord, turn: TurnResult, said = ''): { record: CallRecord; newAlerts: AlertSpec[] } {
  const lines: Line[] = [...(said ? [{ who: 'parent' as const, text: said }] : []), { who: 'saathi', text: turn.reply }];
  const next: CallRecord = { ...rec, turns: rec.turns + 1, transcript: [...rec.transcript, ...lines].slice(-MAX_LINES) };
  const alerts = [...turn.alerts];
  for (const tool of turn.tools) {
    if (tool.tool === 'log_checkin') {
      if (tool.mood) next.mood = tool.mood;
      if (tool.outing && !NO_OUTING.test(tool.outing.trim())) next.outing = tool.outing;
      if (tool.sleep) next.sleep = tool.sleep;
      if (tool.meals) next.meals = tool.meals;
      if (tool.people_met) next.people = add(next.people, tool.people_met);
    } else if (tool.tool === 'log_medicine') {
      next.medicines = [...next.medicines, { name: tool.name, taken: tool.taken }];
      if (!tool.taken) next.concerns = add(next.concerns, [`Had not taken ${tool.name} yet`]);
    } else if (tool.tool === 'note_concern') {
      next.concerns = add(next.concerns, [tool.text]);
    } else if (tool.tool === 'request_callback') {
      next.callback = true;
      alerts.push(CALLBACK); // the family hears at once, as when the rules catch "beta ko bolo phone kare"
    }
  }
  const seen = new Set(rec.alerts.map((a) => `${a.rule}:${a.audience}`));
  const newAlerts = alerts.filter((a, i) => !seen.has(`${a.rule}:${a.audience}`) && alerts.findIndex((b) => b.rule === a.rule && b.audience === a.audience) === i);
  next.alerts = [...rec.alerts, ...newAlerts];
  return { record: next, newAlerts };
}

export const minutesOf = (rec: CallRecord, now: number) => Math.max(1, Math.min(60, Math.round((now - rec.startedAt) / 60_000)));

const SLEEP = { good: 'Slept well.', okay: 'Slept okay.', poor: 'Not sleeping well.' };

/** What the end-of-call summariser read in the conversation (see summarise.ts). */
export type AiSummary = { summary: string; mood: Mood | null; outing: string | null; people_met: string[]; concerns: string[] };

/** One plain-English paragraph for the family, built only from what was logged. */
export function summaryText(rec: CallRecord, addressAs: string, minutes: number): string {
  const parts = [`${addressAs} talked with Saathi for ${minutes} min.`];
  if (rec.outing) parts.push(`Went out: ${rec.outing}.`);
  if (rec.people.length) parts.push(`Met ${rec.people.join(', ')}.`);
  if (rec.sleep) parts.push(SLEEP[rec.sleep]);
  if (rec.meals) parts.push(`Meals: ${rec.meals}.`);
  if (rec.mood) parts.push(`Mood: ${rec.mood}.`);
  if (rec.concerns.length) parts.push(`Mentioned: ${rec.concerns.join('; ')}.`);
  if (rec.callback) parts.push(ASKED);
  if (parts.length === 1) parts.push('A short chat; nothing in particular came up.');
  return parts.join(' ').slice(0, 1200);
}

/**
 * The daily_summaries row for an answered call (the id is added by the caller).
 * With the summariser's reading, its words lead; what the turns logged fills any gap.
 */
export function summaryRow(rec: CallRecord, opts: { elderId: string; addressAs: string; now: number; slot?: string; ai?: AiSummary | null }) {
  const minutes = minutesOf(rec, opts.now);
  const ai = opts.ai;
  const outing = ai ? ai.outing : rec.outing;
  return {
    elder_id: opts.elderId,
    slot: opts.slot ?? new Date(rec.startedAt).toISOString(),
    status: 'answered' as const,
    mood: ai?.mood ?? rec.mood ?? null,
    sleep: rec.sleep ?? null,
    recall: rec.recall ?? null,
    fluency: rec.fluency ?? null,
    outing: outing?.slice(0, 120) ?? null,
    people_met: add(rec.people, ai?.people_met ?? []),
    concerns: add(add(rec.concerns, ai?.concerns ?? []), rec.callback ? [ASKED] : []),
    summary: ai ? `${opts.addressAs} talked with Saathi for ${minutes} min. ${ai.summary}`.slice(0, 1200) : summaryText(rec, opts.addressAs, minutes),
    minutes,
  };
}

/** The summariser's reading of a call whose facts-only row (`summaryId`) is already queued: it improves that row in place. */
export const summaryUpdate = (row: ReturnType<typeof summaryRow>, summaryId: string) => ({
  summary_id: summaryId,
  elder_id: row.elder_id,
  summary: row.summary,
  mood: row.mood,
  outing: row.outing,
  people_met: row.people_met,
  concerns: row.concerns,
});
