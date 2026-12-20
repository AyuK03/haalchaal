import type { TurnResult } from '../agent/turn';
import type { AlertSpec } from '../safety/router';

// What one conversation with Saathi leaves behind for the family: the check-in
// details the model logged, concerns, a request to call, and any safety alerts.
// Pure, so the summary the family reads is tested.

export type Mood = 'good' | 'okay' | 'low';

export type CallRecord = {
  startedAt: number;
  turns: number;
  mood?: Mood;
  outing?: string;
  people: string[];
  concerns: string[];
  callback: boolean;
  alerts: AlertSpec[];
};

export const newRecord = (startedAt: number): CallRecord => ({ startedAt, turns: 0, people: [], concerns: [], callback: false, alerts: [] });

const add = (list: string[], items: string[], max = 10) => [...new Set([...list, ...items.map((s) => s.trim()).filter(Boolean)])].slice(0, max);

/** The record after one turn, and the alerts this turn raised for the first time. */
export function addTurn(rec: CallRecord, turn: TurnResult): { record: CallRecord; newAlerts: AlertSpec[] } {
  const next: CallRecord = { ...rec, turns: rec.turns + 1 };
  for (const tool of turn.tools) {
    if (tool.tool === 'log_checkin') {
      if (tool.mood) next.mood = tool.mood;
      if (tool.outing) next.outing = tool.outing;
      if (tool.people_met) next.people = add(next.people, tool.people_met);
    } else if (tool.tool === 'note_concern') {
      next.concerns = add(next.concerns, [tool.text]);
    } else if (tool.tool === 'request_callback') {
      next.callback = true;
    }
  }
  const seen = new Set(rec.alerts.map((a) => `${a.rule}:${a.audience}`));
  const newAlerts = turn.alerts.filter((a) => !seen.has(`${a.rule}:${a.audience}`));
  next.alerts = [...rec.alerts, ...newAlerts];
  return { record: next, newAlerts };
}

export const minutesOf = (rec: CallRecord, now: number) => Math.max(1, Math.min(60, Math.round((now - rec.startedAt) / 60_000)));

/** One plain-English paragraph for the family, built only from what was logged. */
export function summaryText(rec: CallRecord, addressAs: string, minutes: number): string {
  const parts = [`${addressAs} talked with Saathi for ${minutes} min.`];
  if (rec.outing) parts.push(`Went out: ${rec.outing}.`);
  if (rec.people.length) parts.push(`Met ${rec.people.join(', ')}.`);
  if (rec.mood) parts.push(`Mood: ${rec.mood}.`);
  if (rec.concerns.length) parts.push(`Mentioned: ${rec.concerns.join('; ')}.`);
  if (rec.callback) parts.push('Asked you to call.');
  if (parts.length === 1) parts.push('A short chat; nothing in particular came up.');
  return parts.join(' ').slice(0, 1200);
}

/** The daily_summaries row for an answered call (the id is added by the caller). */
export function summaryRow(rec: CallRecord, opts: { elderId: string; addressAs: string; now: number; slot?: string }) {
  const minutes = minutesOf(rec, opts.now);
  return {
    elder_id: opts.elderId,
    slot: opts.slot ?? new Date(rec.startedAt).toISOString(),
    status: 'answered' as const,
    mood: rec.mood ?? null,
    outing: rec.outing?.slice(0, 120) ?? null,
    people_met: rec.people,
    concerns: [...rec.concerns, ...(rec.callback ? ['Asked you to call'] : [])].slice(0, 10),
    summary: summaryText(rec, opts.addressAs, minutes),
    minutes,
  };
}
