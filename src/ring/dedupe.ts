// Each daily call has two triggers: an exact local alarm and a server push.
// Whichever arrives first rings; the other must not ring a second time. A
// trigger that arrives far too late (the phone was off) doesn't ring at all,
// so the parent isn't woken by a 10:30 call at 23:00.

export type RingSource = 'alarm' | 'push';

export type RingEvent = {
  slot: string; // `${YYYY-MM-DD}T${HH:MM}`, the scheduled call
  source: RingSource;
  receivedAt: number; // ms epoch
};

export type RingLog = { slot: string; source: RingSource; rangAt: number }[];

export const LATE_LIMIT_MS = 45 * 60_000;

export function slotTime(slot: string): number {
  return new Date(slot).getTime();
}

export function decideRing(event: RingEvent, log: RingLog): 'ring' | 'duplicate' | 'too_late' | 'too_early' {
  if (log.some((r) => r.slot === event.slot)) return 'duplicate';
  const delay = event.receivedAt - slotTime(event.slot);
  if (delay > LATE_LIMIT_MS) return 'too_late';
  if (delay < -5 * 60_000) return 'too_early';
  return 'ring';
}

/** On-time rate for the reliability proof: rang within `withinMs` of the slot. */
export function onTimeRate(slots: string[], log: RingLog, withinMs = 2 * 60_000): number {
  if (slots.length === 0) return 1;
  const onTime = slots.filter((slot) => {
    const r = log.find((x) => x.slot === slot);
    return r !== undefined && Math.abs(r.rangAt - slotTime(slot)) <= withinMs;
  });
  return onTime.length / slots.length;
}
