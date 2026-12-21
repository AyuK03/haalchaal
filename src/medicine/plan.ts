import type { CareProfile } from '../profile/schema';

// Medicine reminders: the family writes each medicine with its times; the parent's
// phone rings once per time, listing every medicine due then, exactly as written.

type Medicine = CareProfile['medicines'][number];

/** One line per medicine, read out and shown verbatim: "Metformin 500mg · 1 tablet after food". */
export const medicineLine = (m: Medicine) => (m.dose ? `${m.name} · ${m.dose}` : m.name);

/**
 * What the alarms are given: each reminder time ("HH:mm") and the medicines due then,
 * one per line. Several medicines at the same time make one reminder.
 */
export function reminders(medicines: Medicine[]): Record<string, string> {
  const byTime: Record<string, string[]> = {};
  for (const m of medicines) for (const t of new Set(m.times)) (byTime[t] ??= []).push(medicineLine(m));
  return Object.fromEntries(Object.keys(byTime).sort().map((t) => [t, byTime[t].join('\n')]));
}

/** Same reminders (times and medicines), so the alarms need no change. */
export const sameReminders = (a: Record<string, string>, b: Record<string, string>) =>
  JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

/** Read aloud once when the reminder opens. */
export const spokenReminder = (lines: string[]) =>
  `दवा का समय। ${lines.length ? `${lines.join('। ')}।` : 'अपनी दवा ले लें।'} दवा लेकर, ले ली दबाएँ।`;

// Family side: one row per thing the parent did with a reminder.

/** taken_in_call: the parent said so in a call with Saathi (no tap on the reminder). */
export type MedicineOutcome = 'taken' | 'later' | 'missed' | 'taken_in_call';
export type MedicineLogRow = { slot: string; medicines: string[]; outcome: MedicineOutcome };

export type MedicineDay = {
  date: string; // the parent's local date, "YYYY-MM-DD"
  taken: number; // doses
  total: number; // doses whose reminder has rung
  missed: { time: string; medicines: string[] }[];
  waiting: { time: string; medicines: string[] }[]; // "later", not settled yet
};

/**
 * The parent's latest day of reminders, for the family's Today view. A reminder
 * counts as taken if "Taken" was pressed at any point, missed only if never taken.
 */
export function medicineDay(rows: MedicineLogRow[]): MedicineDay | null {
  if (!rows.length) return null;
  const date = rows.map((r) => r.slot.slice(0, 10)).sort().at(-1)!;
  const slots = new Map<string, { medicines: string[]; outcomes: Set<MedicineOutcome> }>();
  for (const r of rows.filter((x) => x.slot.startsWith(date))) {
    const s = slots.get(r.slot) ?? { medicines: r.medicines, outcomes: new Set() };
    s.outcomes.add(r.outcome);
    slots.set(r.slot, s);
  }
  const day: MedicineDay = { date, taken: 0, total: 0, missed: [], waiting: [] };
  for (const [slot, s] of [...slots].sort(([a], [b]) => a.localeCompare(b))) {
    const n = Math.max(1, s.medicines.length);
    const item = { time: slot.slice(11, 16), medicines: s.medicines };
    day.total += n;
    if (s.outcomes.has('taken') || s.outcomes.has('taken_in_call')) day.taken += n;
    else if (s.outcomes.has('missed')) day.missed.push(item);
    else day.waiting.push(item);
  }
  return day;
}
