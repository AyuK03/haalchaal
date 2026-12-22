import { addDays, parentDay, type TrendInput } from '../insights/trends';
import type { MedicineLogRow } from '../medicine/plan';
import type { AlertRow, SummaryRow } from './fromRows';

// Six months of the sample family's calls, for visitors to the public demo. The
// story: a steady routine; about six weeks ago two missed calls, then low days and
// no outings; the family started calling every evening and she recovered.
// Seeded, so every visitor sees the same story (only the dates move with today).

const DAYS = 182; // a quarter plus the quarter before it, so every comparison has data

/** Small seeded generator (mulberry32): the same numbers on every render and device. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const OUTINGS = ['Temple walk', 'Park walk', 'Vegetable market', "Mrs Verma's house", 'Evening walk with Sharma ji', 'Chemist'];
const PEOPLE = ['Mrs Verma', 'Sharma ji', 'Pinky (granddaughter)', 'Ramesh the milkman', 'Pandit ji', 'Neighbour Sunita'];
const MORNING = ['Metformin 500mg · 1 tablet after food', 'Amlodipine 5mg · 1 tablet'];
const EVENING = ['Metformin 500mg · 1 tablet after food'];

// Days ago with fixed events, so the takeaways tell the story every time.
const MISSED = new Set([45, 44, 41, 20, 9]);
const DIP = { from: 44, to: 31 }; // low mood, no outings
const LOW = new Set([43, 42, 40, 39, 38, 35, 19, 8]);
const FAMILY_STARTED = 36;

const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+05:30`).toISOString();

export function demoTrends(now: Date): TrendInput {
  const rand = seeded(20261222);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const today = parentDay(now);
  const summaries: SummaryRow[] = [];
  const medicines: MedicineLogRow[] = [];
  const alerts: AlertRow[] = [];

  for (let ago = DAYS - 1; ago >= 0; ago--) {
    const day = addDays(today, -ago);
    const r = Array.from({ length: 8 }, rand); // fixed draws per day
    const dip = ago <= DIP.from && ago >= DIP.to;
    const slot = at(day, '10:30');
    if (MISSED.has(ago)) {
      summaries.push({ slot, status: ago === 41 ? 'declined' : 'missed', mood: null, outing: null, people_met: [], concerns: [], summary: null, minutes: null, sleep: null, recall: null });
    } else if (ago === 0) {
      summaries.push({
        slot: at(day, '10:31'),
        status: 'answered',
        mood: 'good',
        outing: 'Temple walk',
        people_met: ['Mrs Verma'],
        concerns: ['Knee pain'],
        summary: 'Amma walked to the temple and met Mrs Verma. She slept well and laughed about the cricket.',
        minutes: 6,
        sleep: 'good',
        recall: 3,
      });
    } else {
      const recovered = ago < FAMILY_STARTED - 4;
      const mood = LOW.has(ago) ? 'low' : dip ? (r[0] < 0.6 ? 'okay' : 'good') : r[0] < 0.72 ? 'good' : 'okay';
      const out = !dip && r[1] < (recovered ? 0.62 : 0.5);
      const people = out ? [pick(PEOPLE), ...(r[2] < 0.3 ? [pick(PEOPLE)] : [])] : r[2] < 0.12 ? ['Pinky (granddaughter)'] : [];
      const concerns = [
        ...(ago === 1 ? ['Knee pain'] : []),
        ...(dip && r[3] < 0.4 ? ['Felt lonely'] : []),
        ...(!dip && r[3] < 0.05 ? ['Mild headache'] : []),
        ...(ago === FAMILY_STARTED ? ['Happy that Rohit now calls every evening'] : []),
      ];
      const outing = out ? pick(OUTINGS) : null;
      summaries.push({
        slot: at(day, r[4] < 0.5 ? '10:30' : '10:34'),
        status: 'answered',
        mood,
        outing,
        people_met: [...new Set(people)],
        concerns,
        summary: outing ? `Amma went out (${outing.toLowerCase()}) and talked with Saathi.` : 'Amma stayed home and talked with Saathi.',
        minutes: dip ? 2 + Math.floor(r[5] * 3) : recovered ? 6 + Math.floor(r[5] * 7) : 4 + Math.floor(r[5] * 6),
        sleep: dip ? (r[6] < 0.4 ? 'poor' : 'okay') : r[6] < 0.72 ? 'good' : r[6] < 0.95 ? 'okay' : 'poor',
        // The games take turns by day: 3 words (steady, with small noise), or naming things (9 to 14).
        recall: ago % 2 ? (r[7] < 0.15 ? null : r[7] < 0.55 ? 3 : r[7] < 0.9 ? 2 : 1) : null,
        fluency: ago % 2 ? null : r[7] < 0.1 ? null : 9 + Math.floor(r[7] * 6),
      });
    }

    // Two reminders a day; the evening one is missed now and then, more in the dip.
    for (const [time, meds, missRate] of [
      ['08:00', MORNING, dip ? 0.08 : 0.015],
      ['20:00', EVENING, dip ? 0.25 : 0.06],
    ] as const) {
      if (ago === 0 && time === '20:00') continue; // tonight's has not rung yet
      const missed = rand() < missRate;
      medicines.push({ slot: `${day}T${time}`, medicines: [...meds], outcome: missed ? 'missed' : 'taken' });
      if (missed)
        alerts.push({ id: `demo-med-${ago}-${time}`, rule: 'medicine_missed', severity: 'info', created_at: at(day, time === '08:00' ? '08:35' : '20:35'), acked_at: ago > 3 ? at(day, '21:00') : null, detail: `${time}: ${meds.join(', ')}` });
    }
  }

  const alert = (ago: number, rule: string, severity: string, acked: boolean, feedback: AlertRow['feedback'] = null): AlertRow => ({
    id: `demo-${rule}-${ago}`,
    rule,
    severity,
    created_at: at(addDays(today, -ago), '11:00'),
    acked_at: acked ? at(addDays(today, -ago), '12:10') : null,
    feedback,
  });
  alerts.push(
    alert(44, 'missed_twice', 'high', true, 'useful'),
    alert(40, 'low_mood_3', 'info', true, 'useful'),
    alert(37, 'no_outing_week', 'info', true),
    alert(1, 'callback_request', 'info', false),
  );
  return { summaries, medicines, alerts: alerts.sort((a, b) => b.created_at.localeCompare(a.created_at)) };
}
