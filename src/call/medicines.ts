import { medicineLine } from '../medicine/plan';
import type { AgentConfig } from '../profile/compile';
import { localDate } from './plan';

// Medicines in the conversation: Saathi asks only about today's doses whose
// reminder was not confirmed with "ले ली" (missed, put off, or not answered yet),
// and once the parent answers, never again in that call. A dose they say they took
// goes to the family as its own outcome, so the family can tell it from a tap.

type Medicine = AgentConfig['medicines'][number];

/** One of today's doses, by its reminder slot ("YYYY-MM-DDTHH:mm", local) and medicine name. */
export type DueDose = { slot: string; name: string };

/** What the phone's reminder log says about a slot (see modules/haalchaal-ring). */
export type ReminderOutcome = { slot: string; outcome?: 'taken' | 'missed' };

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Today's doses whose time has passed and whose reminder was not confirmed taken. */
export function dosesToAsk(medicines: Medicine[], log: ReminderOutcome[], now: Date): DueDose[] {
  const date = localDate(now);
  const time = hhmm(now);
  const taken = new Set(log.filter((e) => e.outcome === 'taken').map((e) => e.slot));
  const due: DueDose[] = [];
  for (const m of medicines) {
    for (const t of new Set(m.times)) {
      const slot = `${date}T${t}`;
      if (t <= time && !taken.has(slot)) due.push({ slot, name: m.name });
    }
  }
  return due;
}

/** The medicines to ask about in this turn: due, and not answered yet in this call. */
export const medicinesToAsk = (medicines: Medicine[], due: DueDose[], answered: { name: string }[]) => {
  const done = new Set(answered.map((a) => a.name.toLowerCase()));
  return medicines.filter((m) => due.some((d) => d.name === m.name) && !done.has(m.name.toLowerCase()));
};

export type CallMedicineRow = { slot: string; medicines: string[]; outcome: 'taken_in_call' };

/**
 * medicine_logs rows for the family: a reminder slot counts only when the parent said
 * they took every medicine due at it (the row lists the slot's medicines as the reminder does).
 */
export function callMedicineRows(medicines: Medicine[], due: DueDose[], answers: { name: string; taken: boolean }[]): CallMedicineRow[] {
  const last = new Map(answers.map((a) => [a.name.toLowerCase(), a.taken])); // a later answer wins
  const slots = [...new Set(due.map((d) => d.slot))].sort();
  return slots
    .filter((slot) => due.filter((d) => d.slot === slot).every((d) => last.get(d.name.toLowerCase()) === true))
    .map((slot) => ({ slot, medicines: medicines.filter((m) => m.times.includes(slot.slice(11))).map(medicineLine), outcome: 'taken_in_call' as const }));
}
