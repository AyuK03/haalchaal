import type { SummaryRow } from '../../family/fromRows';
import { demoTrends } from '../../family/demoTrends';
import { buildReport, reportHtml, reportText } from '../report';
import { clock12, coverageNote, medicinesTakeaway, minutesTakeaway, moodTakeaway, outingsTakeaway, recallTakeaway, sleepTakeaway } from '../takeaways';
import { addDays, buildInsights, toDays, type Day, type Mood, type Sleep } from '../trends';

const call = (day: string, r: Partial<SummaryRow> = {}): SummaryRow => ({
  slot: new Date(`${day}T10:30:00+05:30`).toISOString(),
  status: 'answered',
  mood: null,
  outing: null,
  people_met: [],
  concerns: [],
  summary: null,
  minutes: null,
  ...r,
});
const START = '2026-12-01';
const daysOf = (rows: SummaryRow[], n = 7, medicines: { slot: string; medicines: string[]; outcome: 'taken' | 'missed' | 'later' }[] = []) =>
  toDays({ summaries: rows, medicines, alerts: [] }, START, addDays(START, n - 1));
const moods = (ms: (Mood | 'missed' | null)[]) => daysOf(ms.map((m, i) => (m === 'missed' ? call(addDays(START, i), { status: 'missed' }) : call(addDays(START, i), { mood: m }))));
const sleeps = (ss: Sleep[]) => daysOf(ss.map((s, i) => call(addDays(START, i), { sleep: s })));

describe('mood takeaway', () => {
  it('ties low days to the missed calls before them', () => {
    expect(moodTakeaway(moods(['good', 'missed', 'low', 'good', 'missed', 'low', 'good']))).toBe('Mood mostly good; the 2 low days followed missed calls.');
    expect(moodTakeaway(moods(['good', 'missed', 'low', 'good', 'good', 'good', 'good']))).toBe('Mood mostly good; the 1 low day followed a missed call.');
    expect(moodTakeaway(moods(['good', 'missed', 'low', 'low', 'good', 'good', 'good']))).toBe('Mood mostly good; 2 low days, 1 right after a missed call.');
    expect(moodTakeaway(moods(['good', 'low', 'good', 'good', 'okay', 'good', 'good']))).toBe('Mood mostly good; 1 low day.');
  });

  it('says mixed, often low, or none', () => {
    expect(moodTakeaway(moods(['good', 'okay', 'low', 'good', 'okay', 'low']))).toBe('Mood mixed: 2 good, 2 okay, 2 low days.');
    expect(moodTakeaway(moods(['low', 'low', 'good']))).toBe('Mood often low (2 of 3 days).');
    expect(moodTakeaway(moods(['okay', 'okay', 'good']))).toBe('Mood mostly okay; no low days.');
    expect(moodTakeaway(daysOf([]))).toBe('No calls in this period yet.');
    expect(moodTakeaway(moods([null]))).toBe('No mood readings in this period yet.');
  });
});

describe('sleep takeaway', () => {
  it('reads the usual night and counts poor ones', () => {
    expect(sleepTakeaway(sleeps(['good', 'good', 'poor', 'okay', 'good']))).toBe('Slept well most nights (3 of 5); 1 poor night.');
    expect(sleepTakeaway(sleeps(['poor', 'poor', 'okay']))).toMatch(/^Poor sleep on 2 of 3 nights\. Worth asking about/);
    expect(sleepTakeaway(sleeps(['good', 'okay', 'poor', 'okay']))).toBe('Sleep mixed: 1 good, 2 okay, 1 poor nights.');
  });
});

describe('minutes, outings, medicines', () => {
  const now = new Date('2026-12-14T12:00:00+05:30');
  it('gives the typical call length, the trend and the longest call', () => {
    const rows = [call('2026-12-02', { minutes: 3 }), call('2026-12-03', { minutes: 3 }), call('2026-12-09', { minutes: 6 }), call('2026-12-10', { minutes: 10 })];
    expect(minutesTakeaway(buildInsights({ summaries: rows, medicines: [], alerts: [] }, 'week', now))).toBe(
      'About 8 min on days with a call, up from 3 the previous week; longest 10 min on 10 Dec.',
    );
  });

  it('notices a week indoors and fewer outings than before', () => {
    const indoors = ['08', '09', '10', '11'].map((d) => call(`2026-12-${d}`));
    expect(outingsTakeaway(buildInsights({ summaries: indoors, medicines: [], alerts: [] }, 'week', now))).toMatch(/^No outings mentioned in 4 calls\./);
    const rows = [call('2026-12-02', { outing: 'park' }), call('2026-12-03', { outing: 'market' }), call('2026-12-09', { outing: 'temple', people_met: ['Mrs Verma', 'Sharma ji', 'Pinky', 'Pandit ji'] })];
    expect(outingsTakeaway(buildInsights({ summaries: rows, medicines: [], alerts: [] }, 'week', now))).toBe(
      'Out on 1 of 7 days; met 4 people (Mrs Verma, Sharma ji, Pinky and others). Fewer outings than the previous week (2).',
    );
  });

  it('finds the dose that is missed most', () => {
    const meds = (outcomes: ['08:00' | '20:00', 'taken' | 'missed'][]) =>
      daysOf([], 7, outcomes.map(([t, o], i) => ({ slot: `${addDays(START, i)}T${t}`, medicines: ['Metformin'], outcome: o })));
    expect(medicinesTakeaway(meds([['08:00', 'taken'], ['20:00', 'missed'], ['20:00', 'missed'], ['08:00', 'missed']]))).toBe(
      'Took 25% of doses (1 of 4); 3 doses missed, mostly the 8 pm dose.',
    );
    expect(medicinesTakeaway(meds([['08:00', 'taken']]))).toBe('Took 100% of doses (1 of 1); none missed.');
    expect(medicinesTakeaway(daysOf([]))).toMatch(/^No medicine reminders/);
    expect(clock12('08:30')).toBe('8:30 am');
    expect(clock12('00:00')).toBe('12 am');
  });
});

describe('memory game takeaway', () => {
  const now = new Date('2026-12-31T12:00:00+05:30');
  const played = (scores: number[]) => ({
    summaries: scores.map((s, i) => call(addDays('2026-12-31', i - scores.length + 1), { recall: s })),
    medicines: [],
    alerts: [],
  });
  it('is steady, early, missing or a pattern for the doctor', () => {
    expect(recallTakeaway(buildInsights(played(Array(20).fill(2)), 'month', now))).toBe('Steady: about 2.0 of 3 words recalled over 20 games.');
    expect(recallTakeaway(buildInsights(played([3, 2]), 'month', now))).toBe('About 2.5 of 3 words over 2 games; the trend shows after 14 games.');
    expect(recallTakeaway(buildInsights(played([]), 'month', now))).toBe('The memory game was not played in this period.');
    expect(recallTakeaway(buildInsights(played([...Array(21).fill(3), ...Array(7).fill(1)]), 'month', now))).toBe(
      'Lower lately: 1.0 of 3 words in the last 7 games, 3.0 before. A pattern worth mentioning to the doctor.',
    );
  });
});

describe('coverage', () => {
  it('notes when only a few days have calls', () => {
    const x = buildInsights({ summaries: [call('2026-12-14')], medicines: [], alerts: [] }, 'week', new Date('2026-12-14T12:00:00+05:30'));
    expect(coverageNote(x)).toBe('Calls on 1 of 7 days so far; the picture gets clearer with each call.');
  });
});

describe('the sample family tells its story', () => {
  const now = new Date('2026-12-21T19:00:00+05:30');
  const data = demoTrends(now);
  const month = buildInsights(data, 'month', now);
  const quarter = buildInsights(data, 'quarter', now);

  it('is the same on every visit', () => {
    expect(demoTrends(now)).toEqual(data);
  });

  it('has a good recent month with the two low days after missed calls', () => {
    expect(moodTakeaway(month.days)).toBe('Mood mostly good; the 2 low days followed missed calls.');
    expect(recallTakeaway(month)).toMatch(/^Steady/);
    expect(month.tiles.every((t: { change: string | null }) => t.change)).toBe(true);
  });

  it('shows the dip and the recovery across three months', () => {
    const dip = quarter.days.slice(46, 61); // 44 to 31 days ago, give or take
    expect(dip.filter((d: Day) => d.outing).length).toBe(0);
    expect(dip.filter((d: Day) => d.mood === 'low').length).toBeGreaterThanOrEqual(5);
    expect(quarter.alerts.map((a) => a.rule)).toEqual(expect.arrayContaining(['missed_twice', 'low_mood_3', 'no_outing_week']));
    expect(medicinesTakeaway(quarter.days)).toMatch(/missed/);
  });

  it('builds the doctor report, framed as not a diagnosis', () => {
    const r = buildReport(quarter, 'Kamla Devi (Amma)');
    const text = reportText(r);
    expect(text).toContain('For discussing with the doctor; not a diagnosis.');
    expect(text).toContain('MEMORY GAME (3 WORDS)');
    expect(text).toContain('two missed calls in a row');
    expect(text).toContain('Felt lonely');
    expect(reportHtml(r)).toContain('<h2>Medicines</h2>');
  });
});

describe('report', () => {
  it('escapes what came from calls and leaves out abuse reports', () => {
    const now = new Date('2026-12-14T12:00:00+05:30');
    const x = buildInsights(
      {
        summaries: [call('2026-12-14', { concerns: ['<b>pain</b>'] })],
        medicines: [],
        alerts: [{ rule: 'abuse', severity: 'high', created_at: '2026-12-14T05:00:00Z', acked_at: null }],
      },
      'week',
      now,
    );
    const r = buildReport(x, 'Amma');
    expect(reportHtml(r)).toContain('&lt;b&gt;pain&lt;/b&gt;');
    expect(reportHtml(r)).not.toContain('<b>pain');
    expect(r.sections.find((s) => s.heading === 'Alerts')!.lines).toEqual(['None in this period.']);
    expect(r.title).toBe('Amma: 8 Dec – 14 Dec 2026');
  });
});
