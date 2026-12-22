import type { AlertRow, SummaryRow } from '../family/fromRows';
import { medicineDay, type MedicineLogRow } from '../medicine/plan';

// The family's bigger picture: calls, mood, sleep, outings, medicines and the
// memory game over a week, a month or three, against the period before. Pure, so
// every number and sentence the family reads is tested.

export type Period = 'week' | 'month' | 'quarter';
/** Whole weeks, so weekly bars never have a short first week. */
export const PERIOD_DAYS: Record<Period, number> = { week: 7, month: 28, quarter: 91 };
export const PERIOD_NAME: Record<Period, string> = { week: 'week', month: 'month', quarter: '3 months' };

export type Mood = 'good' | 'okay' | 'low';
export type Sleep = 'good' | 'okay' | 'poor';
export type TrendInput = { summaries: SummaryRow[]; medicines: MedicineLogRow[]; alerts: AlertRow[] };

// shortcut: days are the parent's calendar days in India (IST); store the parent's zone in the profile if families abroad add parents outside India.
const PARENT_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** The parent's calendar day ("YYYY-MM-DD") for a call's instant. */
export const parentDay = (iso: string | Date) => new Date(new Date(iso).getTime() + PARENT_OFFSET_MS).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
/** "21 Dec" */
export const shortDate = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** "Mon" */
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });

export type Day = {
  day: string;
  calls: number; // rings, answered or not
  answered: number;
  mood: Mood | null; // the lowest reading that day, so a low moment is never hidden
  sleep: Sleep | null;
  minutes: number;
  outing: string | null;
  people: string[];
  concerns: string[];
  recall: number[]; // memory-game scores that day (0-3)
  meds: { taken: number; missed: number; unconfirmed: number; missedTimes: string[] };
};

const MOOD_RANK: Record<Mood, number> = { low: 0, okay: 1, good: 2 };
const SLEEP_RANK: Record<Sleep, number> = { poor: 0, okay: 1, good: 2 };
const worse = <T extends string>(rank: Record<T, number>, a: T | null, b: T | null | undefined): T | null =>
  b == null ? a : a == null || rank[b] < rank[a] ? b : a;

/** One entry per calendar day from `from` to `to`, empty days included (so charts show gaps, never bridge them). */
export function toDays(input: TrendInput, from: string, to: string): Day[] {
  const out = new Map<string, Day>();
  for (let d = from; d <= to; d = addDays(d, 1))
    out.set(d, { day: d, calls: 0, answered: 0, mood: null, sleep: null, minutes: 0, outing: null, people: [], concerns: [], recall: [], meds: { taken: 0, missed: 0, unconfirmed: 0, missedTimes: [] } });
  for (const r of [...input.summaries].sort((a, b) => a.slot.localeCompare(b.slot))) {
    const d = out.get(parentDay(r.slot));
    if (!d) continue;
    d.calls++;
    if (r.status !== 'answered') continue;
    d.answered++;
    d.mood = worse(MOOD_RANK, d.mood, r.mood);
    d.sleep = worse(SLEEP_RANK, d.sleep, r.sleep);
    d.minutes += r.minutes ?? 0;
    if (r.outing?.trim()) d.outing = d.outing ? `${d.outing}; ${r.outing}` : r.outing;
    d.people = [...new Set([...d.people, ...r.people_met])];
    d.concerns = [...new Set([...d.concerns, ...r.concerns])];
    if (r.recall != null) d.recall.push(r.recall);
  }
  const medsByDay = new Map<string, MedicineLogRow[]>();
  for (const m of input.medicines) medsByDay.set(m.slot.slice(0, 10), [...(medsByDay.get(m.slot.slice(0, 10)) ?? []), m]);
  for (const [day, rows] of medsByDay) {
    const d = out.get(day);
    const md = medicineDay(rows);
    if (!d || !md) continue;
    const doses = (xs: { medicines: string[] }[]) => xs.reduce((n, x) => n + Math.max(1, x.medicines.length), 0);
    d.meds = { taken: md.taken, missed: doses(md.missed), unconfirmed: doses(md.waiting), missedTimes: md.missed.map((m) => m.time) };
  }
  return [...out.values()];
}

export type Stats = {
  calls: number;
  answered: number;
  minutes: number;
  daysOut: number;
  people: string[];
  medTaken: number;
  medTotal: number;
  moods: Record<Mood, number>;
  sleeps: Record<Sleep, number>;
};

export function stats(days: Day[]): Stats {
  const s: Stats = { calls: 0, answered: 0, minutes: 0, daysOut: 0, people: [], medTaken: 0, medTotal: 0, moods: { good: 0, okay: 0, low: 0 }, sleeps: { good: 0, okay: 0, poor: 0 } };
  const people = new Set<string>();
  for (const d of days) {
    s.calls += d.calls;
    s.answered += d.answered;
    s.minutes += d.minutes;
    if (d.outing) s.daysOut++;
    d.people.forEach((p) => people.add(p));
    s.medTaken += d.meds.taken;
    s.medTotal += d.meds.taken + d.meds.missed + d.meds.unconfirmed;
    if (d.mood) s.moods[d.mood]++;
    if (d.sleep) s.sleeps[d.sleep]++;
  }
  s.people = [...people];
  return s;
}

export const pct = (part: number, whole: number) => (whole ? Math.round((100 * part) / whole) : 0);

export type Tile = { key: string; label: string; value: string; change: string | null };

/** "+3 min vs previous week"; null when there is nothing earlier to compare with. */
export function change(now: number, before: number | null, unit: string, period: Period): string | null {
  if (before == null) return null;
  const d = Math.round(now - before);
  if (d === 0) return `Same as previous ${PERIOD_NAME[period]}`;
  return `${d > 0 ? '+' : '−'}${Math.abs(d)}${unit} vs previous ${PERIOD_NAME[period]}`;
}

export function tiles(cur: Stats, prev: Stats, period: Period): Tile[] {
  const had = prev.calls > 0; // nothing to compare with before the first calls
  const meds = cur.medTotal > 0;
  return [
    { key: 'calls', label: 'Calls answered', value: `${cur.answered} of ${cur.calls}`, change: change(cur.answered, had ? prev.answered : null, '', period) },
    { key: 'minutes', label: 'Minutes talked', value: `${cur.minutes}`, change: change(cur.minutes, had ? prev.minutes : null, ' min', period) },
    { key: 'out', label: 'Days out of the house', value: `${cur.daysOut}`, change: change(cur.daysOut, had ? prev.daysOut : null, '', period) },
    { key: 'people', label: 'People met', value: `${cur.people.length}`, change: change(cur.people.length, had ? prev.people.length : null, '', period) },
    {
      key: 'meds',
      label: 'Medicines taken',
      value: meds ? `${pct(cur.medTaken, cur.medTotal)}%` : 'No reminders',
      change: meds && prev.medTotal ? change(pct(cur.medTaken, cur.medTotal), pct(prev.medTaken, prev.medTotal), ' points', period) : null,
    },
  ];
}

export type Bucket = { from: string; label: string; daysOut: number; people: number; minutes: number };

/** Outings and people per week (per day in the week view). */
export function buckets(days: Day[], period: Period): Bucket[] {
  const size = period === 'week' ? 1 : 7;
  const out: Bucket[] = [];
  for (let i = 0; i < days.length; i += size) {
    const chunk = days.slice(i, i + size);
    const s = stats(chunk);
    out.push({ from: chunk[0].day, label: size === 1 ? weekday(chunk[0].day) : shortDate(chunk[0].day), daysOut: s.daysOut, people: s.people.length, minutes: s.minutes });
  }
  return out;
}

export type Game = { day: string; score: number; avg: number };
export type RecallTrend = { recent: number; earlier: number; games: number; dropped: boolean };

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Every game of one kind in order, each with the average of the last 7 games up to it. */
export function games(summaries: SummaryRow[], key: 'recall' | 'fluency' = 'recall'): Game[] {
  const played = summaries.filter((r) => r.status === 'answered' && r[key] != null).sort((a, b) => a.slot.localeCompare(b.slot));
  return played.map((r, i) => ({ day: parentDay(r.slot), score: r[key]!, avg: mean(played.slice(Math.max(0, i - 6), i + 1).map((x) => x[key]!)) }));
}

/**
 * The same rule as the server's memory_trend alert: the last 7 games against the
 * 21 before them, once there are at least 14 games; a drop of 1 word or more counts.
 */
export function recallTrend(all: Game[], drop = 1): RecallTrend | null {
  const last = all.slice(-28);
  if (last.length < 14) return null;
  const recent = mean(last.slice(-7).map((g) => g.score));
  const earlier = mean(last.slice(0, -7).map((g) => g.score));
  return { recent, earlier, games: last.length, dropped: earlier - recent >= drop };
}

/** The naming game counts drop by more than the 3-word game's: 3 fewer things on average. */
export const NAMING_DROP = 3;

export type Insights = {
  period: Period;
  from: string;
  to: string;
  days: Day[];
  cur: Stats;
  prev: Stats;
  tiles: Tile[];
  buckets: Bucket[];
  games: Game[]; // in the period
  recall: RecallTrend | null; // as of the period's end
  naming: Game[]; // naming games in the period
  namingTrend: RecallTrend | null;
  alerts: AlertRow[]; // raised in the period
};

export function buildInsights(input: TrendInput, period: Period, now: Date): Insights {
  const n = PERIOD_DAYS[period];
  const to = parentDay(now);
  const from = addDays(to, -(n - 1));
  const days = toDays(input, from, to);
  const prevDays = toDays(input, addDays(from, -n), addDays(from, -1));
  const cur = stats(days);
  const prev = stats(prevDays);
  const allGames = games(input.summaries).filter((g) => g.day <= to);
  const allNaming = games(input.summaries, 'fluency').filter((g) => g.day <= to);
  return {
    period,
    from,
    to,
    days,
    cur,
    prev,
    tiles: tiles(cur, prev, period),
    buckets: buckets(days, period),
    games: allGames.filter((g) => g.day >= from),
    recall: recallTrend(allGames),
    naming: allNaming.filter((g) => g.day >= from),
    namingTrend: recallTrend(allNaming, NAMING_DROP),
    alerts: input.alerts.filter((a) => parentDay(a.created_at) >= from && parentDay(a.created_at) <= to),
  };
}
