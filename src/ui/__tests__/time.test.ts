import { addMinutes, display, label, partOfDay } from '../time';

describe('time helpers', () => {
  it('steps in 15 minutes and wraps round midnight', () => {
    expect(addMinutes('10:30', 15)).toBe('10:45');
    expect(addMinutes('10:30', -15)).toBe('10:15');
    expect(addMinutes('23:45', 15)).toBe('00:00');
    expect(addMinutes('00:00', -15)).toBe('23:45');
  });

  it('snaps an odd time onto the 15-minute grid before stepping', () => {
    expect(addMinutes('10:07', 15)).toBe('10:15');
  });

  it('names the part of the day in Hindi and English', () => {
    expect(partOfDay('04:30')).toEqual({ hi: 'रात', en: 'night' });
    expect(partOfDay('09:00')).toEqual({ hi: 'सुबह', en: 'morning' });
    expect(partOfDay('13:00')).toEqual({ hi: 'दोपहर', en: 'afternoon' });
    expect(partOfDay('19:00')).toEqual({ hi: 'शाम', en: 'evening' });
    expect(partOfDay('21:30')).toEqual({ hi: 'रात', en: 'night' });
  });

  it('shows a 12-hour clock, never 24-hour', () => {
    expect(display('19:00').clock).toBe('7:00');
    expect(display('00:15').clock).toBe('12:15');
    expect(display('12:00').clock).toBe('12:00');
    expect(label('10:30')).toBe('10:30 सुबह (morning)');
  });
});
