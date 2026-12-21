import type { SummaryRow } from '../../family/fromRows';
import { addDays, buckets, buildInsights, change, games, parentDay, recallTrend, toDays, type TrendInput } from '../trends';

const call = (day: string, r: Partial<SummaryRow> = {}, time = '10:30'): SummaryRow => ({
  slot: new Date(`${day}T${time}:00+05:30`).toISOString(),
  status: 'answered',
  mood: null,
  outing: null,
  people_met: [],
  concerns: [],
  summary: null,
  minutes: null,
  ...r,
});
const input = (summaries: SummaryRow[], extra: Partial<TrendInput> = {}): TrendInput => ({ summaries, medicines: [], alerts: [], ...extra });

describe('parent calendar day', () => {
  it('uses the parent’s day in India, not UTC or the viewer’s zone', () => {
    expect(parentDay('2026-12-20T20:00:00Z')).toBe('2026-12-21'); // 1:30 am in India
    expect(parentDay('2026-12-20T18:00:00Z')).toBe('2026-12-20'); // 11:30 pm in India
  });

  it('steps across months', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('days', () => {
  it('keeps empty days as gaps and folds two calls into one day', () => {
    const days = toDays(
      input([
        call('2026-12-01', { mood: 'good', sleep: 'good', minutes: 5, outing: 'park', people_met: ['Sharma ji'], recall: 3 }),
        call('2026-12-01', { mood: 'low', minutes: 3, people_met: ['Sharma ji', 'Pinky'], recall: 2 }, '18:00'),
        call('2026-12-03', { status: 'missed' }),
      ]),
      '2026-12-01',
      '2026-12-03',
    );
    expect(days.map((d) => d.day)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(days[0]).toMatchObject({ calls: 2, answered: 2, mood: 'low', sleep: 'good', minutes: 8, outing: 'park', people: ['Sharma ji', 'Pinky'], recall: [3, 2] });
    expect(days[1]).toMatchObject({ calls: 0, mood: null });
    expect(days[2]).toMatchObject({ calls: 1, answered: 0, mood: null });
  });

  it('counts doses per day: taken if ever taken, missed, or put off and never confirmed', () => {
    const days = toDays(
      input([], {
        medicines: [
          { slot: '2026-12-01T08:00', medicines: ['A', 'B'], outcome: 'later' },
          { slot: '2026-12-01T08:00', medicines: ['A', 'B'], outcome: 'taken' },
          { slot: '2026-12-01T20:00', medicines: ['A'], outcome: 'missed' },
          { slot: '2026-12-02T08:00', medicines: ['A'], outcome: 'later' },
        ],
      }),
      '2026-12-01',
      '2026-12-02',
    );
    expect(days[0].meds).toEqual({ taken: 2, missed: 1, unconfirmed: 0, missedTimes: ['20:00'] });
    expect(days[1].meds).toEqual({ taken: 0, missed: 0, unconfirmed: 1, missedTimes: [] });
  });
});

describe('period and comparison', () => {
  const now = new Date('2026-12-14T12:00:00+05:30');

  it('compares a week with the week before', () => {
    const rows = [
      ...['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-14'].map((d) => call(d, { minutes: 6, outing: d === '2026-12-14' ? 'temple' : null, people_met: ['Mrs Verma'] })),
      call('2026-12-11', { status: 'missed' }),
      call('2026-12-02', { minutes: 4, outing: 'market' }),
      call('2026-12-03', { minutes: 4, outing: 'park' }),
    ];
    const x = buildInsights(input(rows), 'week', now);
    expect([x.from, x.to]).toEqual(['2026-12-08', '2026-12-14']);
    expect(x.tiles.map((t) => [t.label, t.value, t.change])).toEqual([
      ['Calls answered', '4 of 5', '+2 vs previous week'],
      ['Minutes talked', '24', '+16 min vs previous week'],
      ['Days out of the house', '1', '−1 vs previous week'],
      ['People met', '1', '+1 vs previous week'],
      ['Medicines taken', 'No reminders', null],
    ]);
  });

  it('shows no change when there is nothing earlier', () => {
    const x = buildInsights(input([call('2026-12-14', { minutes: 5 })]), 'week', now);
    expect(x.tiles.every((t) => t.change === null)).toBe(true);
  });

  it('words changes plainly', () => {
    expect(change(5, 5, '', 'month')).toBe('Same as previous month');
    expect(change(90, 95, ' points', 'quarter')).toBe('−5 points vs previous 3 months');
    expect(change(3, null, '', 'week')).toBeNull();
  });

  it('cuts a month into whole weeks and a week into days', () => {
    const x = buildInsights(input([]), 'month', now);
    expect(x.days).toHaveLength(28);
    expect(buckets(x.days, 'month').map((b) => b.label)).toEqual(['17 Nov', '24 Nov', '1 Dec', '8 Dec']);
    expect(buckets(buildInsights(input([]), 'week', now).days, 'week')).toHaveLength(7);
  });

  it('keeps alerts raised in the period only', () => {
    const alerts = [
      { rule: 'fall', severity: 'high', created_at: '2026-12-13T05:00:00Z', acked_at: null },
      { rule: 'fall', severity: 'high', created_at: '2026-11-30T05:00:00Z', acked_at: null },
    ];
    expect(buildInsights(input([], { alerts }), 'week', now).alerts).toHaveLength(1);
  });
});

describe('memory game', () => {
  const played = (scores: number[]) => scores.map((s, i) => call(addDays('2026-11-01', i), { recall: s }));

  it('averages the last 7 games at each game, skipping calls without a game', () => {
    const g = games([...played([3, 2, 1]), call('2026-11-10', { recall: null }), call('2026-11-11', { status: 'missed' })]);
    expect(g.map((x) => x.avg)).toEqual([3, 2.5, 2]);
  });

  it('needs 14 games before it reads a trend', () => {
    expect(recallTrend(games(played(Array(13).fill(3))))).toBeNull();
    expect(recallTrend(games(played(Array(14).fill(3))))).toMatchObject({ dropped: false, games: 14 });
  });

  it('flags a drop of a word or more: last 7 against the 21 before', () => {
    const t = recallTrend(games(played([...Array(21).fill(3), ...Array(7).fill(2)])))!;
    expect(t).toMatchObject({ recent: 2, earlier: 3, dropped: true });
    expect(recallTrend(games(played([...Array(21).fill(3), ...Array(7).fill(2.2)])))!.dropped).toBe(false);
  });

  it('looks at no more than the last 28 games', () => {
    const t = recallTrend(games(played([...Array(10).fill(0), ...Array(21).fill(2), ...Array(7).fill(2)])))!;
    expect(t).toMatchObject({ earlier: 2, games: 28, dropped: false });
  });
});
