// Day-level alert rules, run after each call over recent history. In-call
// alerts (crisis, emergency, scam, abuse) come from the safety router; these
// catch patterns across days. All deterministic.

export type CallRecord = { slot: string; status: 'answered' | 'missed' | 'declined' };
export type MoodRecord = { date: string; mood: 'good' | 'okay' | 'low' | 'unknown' };
export type MedRecord = { date: string; medicine: string; status: 'taken' | 'missed' | 'unknown' };

export type DayAlert =
  | { rule: 'missed_calls'; count: number }
  | { rule: 'low_mood_days'; days: number }
  | { rule: 'medicine_missed'; medicine: string; days: number };

/** Two scheduled calls in a row unanswered ("declined" = parent said not today: respected, not alarming). */
export function missedCalls(calls: CallRecord[]): DayAlert | null {
  const sorted = [...calls].sort((a, b) => a.slot.localeCompare(b.slot));
  let streak = 0;
  for (let i = sorted.length - 1; i >= 0 && sorted[i].status === 'missed'; i--) streak++;
  return streak >= 2 ? { rule: 'missed_calls', count: streak } : null;
}

/** Three most recent days with a mood all low. */
export function lowMoodDays(moods: MoodRecord[], days = 3): DayAlert | null {
  const byDay = new Map<string, MoodRecord['mood']>();
  for (const m of [...moods].sort((a, b) => a.date.localeCompare(b.date))) {
    if (m.mood !== 'unknown') byDay.set(m.date, m.mood); // last reading of the day wins
  }
  const recent = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-days);
  return recent.length === days && recent.every(([, m]) => m === 'low') ? { rule: 'low_mood_days', days } : null;
}

/** Same profile medicine missed on each of the last `days` days it was asked about. */
export function medicineMissed(records: MedRecord[], days = 2): DayAlert[] {
  const byMed = new Map<string, Map<string, MedRecord['status']>>();
  for (const r of records) {
    if (r.status === 'unknown') continue;
    const m = byMed.get(r.medicine) ?? new Map();
    // A day counts as missed only if no dose that day was taken.
    if (m.get(r.date) !== 'taken') m.set(r.date, r.status);
    byMed.set(r.medicine, m);
  }
  const alerts: DayAlert[] = [];
  for (const [medicine, perDay] of byMed) {
    const recent = [...perDay.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-days);
    if (recent.length === days && recent.every(([, s]) => s === 'missed')) alerts.push({ rule: 'medicine_missed', medicine, days });
  }
  return alerts;
}
