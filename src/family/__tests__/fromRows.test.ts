import { dayLabel, helpBanner, toDaySummary, type SummaryRow } from '../fromRows';

const now = new Date(2026, 11, 20, 19, 0);
const row = (r: Partial<SummaryRow>): SummaryRow => ({
  slot: new Date(2026, 11, 20, 10, 30).toISOString(),
  status: 'answered',
  mood: null,
  outing: null,
  people_met: [],
  concerns: [],
  summary: null,
  minutes: null,
  ...r,
});

describe('family Today view from real rows', () => {
  it('shows an answered call with what came up, open alerts first', () => {
    const day = toDaySummary(
      row({ mood: 'good', outing: 'park walk', people_met: ['Sharma ji'], concerns: ['knee pain'], summary: 'Amma talked with Saathi for 4 min.', minutes: 4 }),
      [
        { rule: 'fall', severity: 'high', created_at: '', acked_at: null },
        { rule: 'scam', severity: 'high', created_at: '', acked_at: '2026-12-20' },
      ],
      'Amma',
      now,
    );
    expect(day.call).toMatchObject({ minutes: 4, status: 'answered', day: 'Today' });
    expect(day.signals).toEqual([
      { label: 'Mood', value: 'Good' },
      { label: 'Went out', value: 'park walk' },
      { label: 'Met', value: 'Sharma ji' },
    ]);
    expect(day.worthKnowing).toEqual(['Mentioned a fall. Please call to check.', 'knee pain']);
  });

  it('says plainly when the call was missed', () => {
    const day = toDaySummary(row({ status: 'missed' }), [], 'Papa ji', now);
    expect(day.story).toBe("Papa ji didn't take Saathi's call. A short call from you would mean a lot.");
    expect(day.signals).toEqual([]);
  });

  it('labels the day', () => {
    expect(dayLabel(new Date(2026, 11, 19, 10).toISOString(), now)).toBe('Yesterday');
  });
});

describe('Help banner', () => {
  const now = new Date('2026-12-21T10:00:00Z');
  const help = (r: Partial<{ created_at: string; acked_at: string | null; detail: string | null }>) => ({
    rule: 'help_button',
    severity: 'critical',
    created_at: '2026-12-21T09:30:00Z',
    acked_at: null,
    detail: 'Location (within 18 m): https://maps.google.com/?q=26.84669,80.94617',
    ...r,
  });

  it('shows the latest unacknowledged Help press with its map link', () => {
    const b = helpBanner([help({ created_at: '2026-12-21T08:00:00Z', detail: null }), help({})], now);
    expect(b).toMatchObject({ day: 'Today', mapLink: 'https://maps.google.com/?q=26.84669,80.94617' });
  });

  it('drops a Help press once acknowledged or a day old', () => {
    expect(helpBanner([help({ acked_at: '2026-12-21T09:40:00Z' })], now)).toBeNull();
    expect(helpBanner([help({ created_at: '2026-12-20T09:00:00Z' })], now)).toBeNull();
    expect(helpBanner([{ rule: 'fall', severity: 'high', created_at: '2026-12-21T09:30:00Z', acked_at: null }], now)).toBeNull();
  });
});
