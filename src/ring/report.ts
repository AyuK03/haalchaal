// Turns the ring log into the reliability verdict for the daily-ring test.
// A ring that never fired leaves no log entry, so the expected rings are
// worked out from the call times and the start of the test, and any expected
// ring with no entry counts as missed.

export type LoggedRing = { slot: string; time: string; dueAt: number; firedAt: number; outcome?: string };

export type RingRow = {
  slot: string;
  status: 'on_time' | 'late' | 'missed';
  delayMinutes: number | null;
  outcome?: string;
};

export type RingReport = {
  rows: RingRow[];
  expected: number;
  onTime: number;
  onTimeRate: number;
  days: number;
  passed: boolean;
};

export const ON_TIME_MS = 2 * 60_000;
export const TARGET_RATE = 0.95;
export const TARGET_DAYS = 5;

const pad = (n: number) => String(n).padStart(2, '0');
const slotOf = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Every daily ring that should have happened between `since` and `now` (local time). */
export function expectedSlots(times: string[], since: number, now: number): { slot: string; dueAt: number }[] {
  if (!since || times.length === 0) return [];
  const out: { slot: string; dueAt: number }[] = [];
  const day = new Date(since);
  day.setHours(0, 0, 0, 0);
  for (; day.getTime() <= now; day.setDate(day.getDate() + 1)) {
    for (const t of [...times].sort()) {
      const [h, m] = t.split(':').map(Number);
      const due = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
      // Count it once it has had its full on-time window to arrive.
      if (due.getTime() > since && due.getTime() + ON_TIME_MS < now) out.push({ slot: slotOf(due), dueAt: due.getTime() });
    }
  }
  return out;
}

export function ringReport(times: string[], since: number, now: number, log: LoggedRing[]): RingReport {
  const daily = log.filter((e) => e.time !== 'test');
  const rows: RingRow[] = expectedSlots(times, since, now).map(({ slot, dueAt }) => {
    const hit = daily.find((e) => e.slot === slot);
    if (!hit) return { slot, status: 'missed', delayMinutes: null };
    const delay = hit.firedAt - dueAt;
    return {
      slot,
      status: Math.abs(delay) <= ON_TIME_MS ? 'on_time' : 'late',
      delayMinutes: Math.round((delay / 60_000) * 10) / 10,
      outcome: hit.outcome,
    };
  });
  const onTime = rows.filter((r) => r.status === 'on_time').length;
  const days = new Set(rows.map((r) => r.slot.slice(0, 10))).size;
  const onTimeRate = rows.length ? onTime / rows.length : 0;
  return { rows, expected: rows.length, onTime, onTimeRate, days, passed: days >= TARGET_DAYS && onTimeRate >= TARGET_RATE };
}
