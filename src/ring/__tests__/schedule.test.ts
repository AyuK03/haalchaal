import { cleanTimes, inWords, nextCall, tooClose } from '../schedule';

const at = (h: number, m: number) => new Date(2026, 11, 20, h, m);

describe('daily call times', () => {
  it('sorts and drops duplicates', () => {
    expect(cleanTimes(['19:00', '10:30', '19:00'])).toEqual(['10:30', '19:00']);
  });

  it('flags calls less than an hour apart, also across midnight', () => {
    expect(tooClose(['10:30', '11:00'])).toEqual(['10:30', '11:00']);
    expect(tooClose(['23:45', '00:15'])).toEqual(['23:45', '00:15']);
    expect(tooClose(['10:30', '19:00'])).toBeNull();
    expect(tooClose(['10:30'])).toBeNull();
  });

  it('finds the next call today, or tomorrow morning', () => {
    expect(nextCall(['10:30', '19:00'], at(16, 40))).toEqual({ time: '19:00', inMinutes: 140 });
    expect(nextCall(['10:30', '19:00'], at(21, 0))).toEqual({ time: '10:30', inMinutes: 810 });
    expect(nextCall(['19:00'], at(19, 0))).toEqual({ time: '19:00', inMinutes: 1440 });
  });

  it('says how long until then in both languages', () => {
    expect(inWords(140)).toEqual({ hi: '2 घंटे 20 मिनट में', en: 'in 2 h 20 min' });
    expect(inWords(45)).toEqual({ hi: '45 मिनट में', en: 'in 45 min' });
  });
});
