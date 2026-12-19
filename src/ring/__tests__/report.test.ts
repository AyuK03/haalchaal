import { expectedSlots, ringReport, type LoggedRing } from '../report';

const at = (y: number, mo: number, d: number, h: number, mi: number, s = 0) => new Date(y, mo - 1, d, h, mi, s).getTime();
const ring = (slot: string, firedAt: number, extra: Partial<LoggedRing> = {}): LoggedRing => {
  const [date, time] = slot.split('T');
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  return { slot, time, dueAt: at(y, mo, d, h, mi), firedAt, ...extra };
};

describe('expectedSlots', () => {
  it('counts only rings after the start whose on-time window has passed', () => {
    const since = at(2026, 12, 20, 12, 0);
    const now = at(2026, 12, 21, 10, 31);
    expect(expectedSlots(['10:30', '19:00'], since, now).map((s) => s.slot)).toEqual(['2026-12-20T19:00']);
    expect(expectedSlots(['10:30', '19:00'], since, at(2026, 12, 21, 10, 33)).map((s) => s.slot)).toEqual([
      '2026-12-20T19:00',
      '2026-12-21T10:30',
    ]);
  });

  it('is empty before the test starts', () => {
    expect(expectedSlots(['10:30'], 0, Date.now())).toEqual([]);
  });
});

describe('ringReport', () => {
  const since = at(2026, 12, 20, 9, 0);

  it('marks missing rings as missed, not just absent', () => {
    const now = at(2026, 12, 21, 9, 0);
    const r = ringReport(['10:30', '19:00'], since, now, [ring('2026-12-20T10:30', at(2026, 12, 20, 10, 30, 20))]);
    expect(r.rows.map((x) => x.status)).toEqual(['on_time', 'missed']);
    expect(r.onTimeRate).toBe(0.5);
  });

  it('separates late from on time and ignores test rings', () => {
    const now = at(2026, 12, 21, 9, 0);
    const r = ringReport(['10:30', '19:00'], since, now, [
      ring('2026-12-20T10:30', at(2026, 12, 20, 10, 41)),
      ring('2026-12-20T19:00', at(2026, 12, 20, 19, 0, 50), { outcome: 'answered' }),
      { slot: '2026-12-20T11:00', time: 'test', dueAt: 0, firedAt: 0 },
    ]);
    expect(r.rows).toEqual([
      { slot: '2026-12-20T10:30', status: 'late', delayMinutes: 11, outcome: undefined },
      { slot: '2026-12-20T19:00', status: 'on_time', delayMinutes: 0.8, outcome: 'answered' },
    ]);
  });

  it('passes after 5 days at 95% or more', () => {
    const times = ['10:30', '19:00'];
    const log: LoggedRing[] = [];
    for (let d = 20; d <= 24; d++) {
      for (const t of times) {
        const [h, m] = t.split(':').map(Number);
        log.push(ring(`2026-12-${d}T${t}`, at(2026, 12, d, h, m, 30)));
      }
    }
    const r = ringReport(times, since, at(2026, 12, 25, 9, 0), log);
    expect(r).toMatchObject({ expected: 10, onTime: 10, days: 5, passed: true });
    const oneMissed = ringReport(times, since, at(2026, 12, 25, 9, 0), log.slice(1));
    expect(oneMissed.passed).toBe(false); // 9 of 10 = 90%
  });
});
