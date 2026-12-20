import { medicineDay, reminders, sameReminders, spokenReminder } from '../plan';

describe('medicine reminders', () => {
  const meds = [
    { name: 'Metformin 500mg', dose: '1 tablet after food', times: ['08:00', '20:00'] },
    { name: 'Amlodipine', times: ['08:00'] },
    { name: 'Vitamin D', times: ['13:00', '13:00'] },
  ];

  it('rings once per time, with every medicine due then, as written', () => {
    expect(reminders(meds)).toEqual({
      '08:00': 'Metformin 500mg · 1 tablet after food\nAmlodipine',
      '13:00': 'Vitamin D',
      '20:00': 'Metformin 500mg · 1 tablet after food',
    });
    expect(reminders([])).toEqual({});
  });

  it('re-arms only when the reminders change', () => {
    expect(sameReminders(reminders(meds), reminders([...meds]))).toBe(true);
    expect(sameReminders(reminders(meds), reminders(meds.slice(1)))).toBe(false);
  });

  it('reads the medicines aloud', () => {
    expect(spokenReminder(['Amlodipine'])).toContain('Amlodipine');
    expect(spokenReminder([])).toContain('अपनी दवा ले लें');
  });
});

describe('medicine status for the family', () => {
  it('counts doses on the latest day and highlights a missed one', () => {
    const day = medicineDay([
      { slot: '2026-12-20T20:00', medicines: ['Metformin'], outcome: 'missed' },
      { slot: '2026-12-21T08:00', medicines: ['Metformin', 'Amlodipine'], outcome: 'later' },
      { slot: '2026-12-21T08:00', medicines: ['Metformin', 'Amlodipine'], outcome: 'taken' },
      { slot: '2026-12-21T13:00', medicines: ['Vitamin D'], outcome: 'later' },
      { slot: '2026-12-21T13:00', medicines: ['Vitamin D'], outcome: 'missed' },
      { slot: '2026-12-21T20:00', medicines: ['Metformin'], outcome: 'later' },
    ]);
    expect(day).toEqual({
      date: '2026-12-21',
      taken: 2,
      total: 4,
      missed: [{ time: '13:00', medicines: ['Vitamin D'] }],
      waiting: [{ time: '20:00', medicines: ['Metformin'] }],
    });
  });

  it('is empty without reminders', () => {
    expect(medicineDay([])).toBeNull();
  });
});
