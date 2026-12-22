import { addDays, pct, PERIOD_NAME, shortDate, type Day, type Insights } from './trends';

// One plain-English line under each chart, written by fixed rules from the
// numbers (never by a model), so the family can trust and compare them.

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const one = (x: number) => x.toFixed(1);

/** "8 pm" from "20:00" */
export function clock12(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const hr = h % 12 || 12;
  return `${hr}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}

function noCalls(days: Day[]): string | null {
  return days.some((d) => d.calls) ? null : 'No calls in this period yet.';
}

/** A missed or turned-down call the day before (and nothing answered that day). */
const afterMissed = (days: Day[], d: Day) => {
  const before = days.find((x) => x.day === addDays(d.day, -1));
  return !!before && before.calls > 0 && before.answered === 0;
};

export function moodTakeaway(days: Day[]): string {
  const read = days.filter((d) => d.mood);
  if (!read.length) return noCalls(days) ?? 'No mood readings in this period yet.';
  const c = { good: 0, okay: 0, low: 0 };
  read.forEach((d) => c[d.mood!]++);
  const top = (['good', 'okay', 'low'] as const).find((m) => c[m] * 2 > read.length);
  const head = top ? (top === 'low' ? `Mood often low (${c.low} of ${read.length} days)` : `Mood mostly ${top}`) : `Mood mixed: ${c.good} good, ${c.okay} okay, ${c.low} low days`;
  if (!c.low) return `${head}; no low days.`;
  if (top === 'low' || !top) return `${head}.`;
  const lowDays = read.filter((d) => d.mood === 'low');
  const after = lowDays.filter((d) => afterMissed(days, d)).length;
  if (after === c.low) return c.low === 1 ? `${head}; the 1 low day followed a missed call.` : `${head}; the ${c.low} low days followed missed calls.`;
  if (after) return `${head}; ${plural(c.low, 'low day')}, ${after} right after a missed call.`;
  return `${head}; ${plural(c.low, 'low day')}.`;
}

export function sleepTakeaway(days: Day[]): string {
  const read = days.filter((d) => d.sleep);
  if (!read.length) return noCalls(days) ?? 'No sleep readings in this period yet.';
  const c = { good: 0, okay: 0, poor: 0 };
  read.forEach((d) => c[d.sleep!]++);
  const poor = c.poor ? `; ${plural(c.poor, 'poor night')}` : '';
  if (c.good * 2 > read.length) return `Slept well most nights (${c.good} of ${read.length})${poor}.`;
  if (c.poor * 2 > read.length) return `Poor sleep on ${c.poor} of ${read.length} nights. Worth asking about, and mentioning to the doctor if it goes on.`;
  return `Sleep mixed: ${c.good} good, ${c.okay} okay, ${c.poor} poor nights.`;
}

export function minutesTakeaway(x: Insights): string {
  const talked = x.days.filter((d) => d.answered);
  if (!talked.length) return noCalls(x.days) ?? 'No answered calls in this period.';
  const avg = Math.round(x.cur.minutes / talked.length);
  const prevDays = x.prev.answered ? Math.round(x.prev.minutes / Math.max(1, x.prev.answered)) : null;
  const longest = talked.reduce((a, b) => (b.minutes > a.minutes ? b : a));
  const trend = prevDays != null && Math.abs(avg - prevDays) >= 2 ? `, ${avg > prevDays ? 'up' : 'down'} from ${prevDays} the previous ${PERIOD_NAME[x.period]}` : '';
  return `About ${avg} min on days with a call${trend}; longest ${longest.minutes} min on ${shortDate(longest.day)}.`;
}

export function outingsTakeaway(x: Insights): string {
  const none = noCalls(x.days);
  if (none) return none;
  const { daysOut, people, answered } = x.cur;
  if (!daysOut && answered >= 4) return `No outings mentioned in ${plural(answered, 'call')}. A gentle nudge to step out, or a visit, may help.`;
  const head = `Out on ${daysOut} of ${x.days.length} days; met ${plural(people.length, 'person', 'people')}${people.length ? ` (${people.slice(0, 3).join(', ')}${people.length > 3 ? ' and others' : ''})` : ''}`;
  if (!x.prev.calls) return `${head}.`;
  if (daysOut < x.prev.daysOut) return `${head}. Fewer outings than the previous ${PERIOD_NAME[x.period]} (${x.prev.daysOut}).`;
  if (daysOut > x.prev.daysOut) return `${head}. More than the previous ${PERIOD_NAME[x.period]} (${x.prev.daysOut}).`;
  return `${head}.`;
}

export function medicinesTakeaway(days: Day[]): string {
  const taken = days.reduce((n, d) => n + d.meds.taken, 0);
  const missed = days.reduce((n, d) => n + d.meds.missed, 0);
  const total = taken + missed + days.reduce((n, d) => n + d.meds.unconfirmed, 0);
  if (!total) return 'No medicine reminders in this period. Add medicines in the care profile to see them here.';
  const head = `Took ${pct(taken, total)}% of doses (${taken} of ${total})`;
  if (!missed) return taken === total ? `${head}; none missed.` : `${head}; the rest were put off and not confirmed.`;
  const times = days.flatMap((d) => d.meds.missedTimes);
  const counts = new Map<string, number>();
  times.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1));
  const [worst, n] = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const pattern = times.length >= 2 && n * 2 >= times.length ? `, mostly the ${clock12(worst)} dose` : '';
  return `${head}; ${plural(missed, 'dose')} missed${pattern}.`;
}

export const RECALL_CAPTION = 'A gentle daily exercise, not a medical test. Mention a steady drop to the doctor.';

export function namingTakeaway(x: Insights): string {
  if (!x.naming.length) return 'The naming game was not played in this period.';
  const t = x.namingTrend;
  if (t?.dropped) return `Fewer lately: about ${Math.round(t.recent)} named in the last 7 games, ${Math.round(t.earlier)} before. A pattern worth mentioning to the doctor.`;
  const avg = x.naming.reduce((n, g) => n + g.score, 0) / x.naming.length;
  if (!t) return `About ${Math.round(avg)} named each time over ${plural(x.naming.length, 'game')}; the trend shows after 14 games.`;
  return `Steady: about ${Math.round(avg)} named each time over ${plural(x.naming.length, 'game')}.`;
}

export function recallTakeaway(x: Insights): string {
  if (!x.games.length) return 'The memory game was not played in this period.';
  if (x.recall?.dropped)
    return `Lower lately: ${one(x.recall.recent)} of 3 words in the last 7 games, ${one(x.recall.earlier)} before. A pattern worth mentioning to the doctor.`;
  const avg = x.games.reduce((n, g) => n + g.score, 0) / x.games.length;
  if (!x.recall) return `About ${one(avg)} of 3 words over ${plural(x.games.length, 'game')}; the trend shows after 14 games.`;
  return `Steady: about ${one(avg)} of 3 words recalled over ${plural(x.games.length, 'game')}.`;
}

/** How much of the period has calls, when it is too little to read much into. */
export function coverageNote(x: Insights): string | null {
  const withCalls = x.days.filter((d) => d.calls).length;
  if (!withCalls) return null;
  return withCalls * 2 < x.days.length ? `Calls on ${withCalls} of ${x.days.length} days so far; the picture gets clearer with each call.` : null;
}
