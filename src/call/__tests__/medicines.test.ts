import { callMedicineRows, dosesToAsk, medicinesToAsk } from '../medicines';

const meds = [
  { name: 'Amlodipine', dose: '5 mg', times: ['09:00', '21:00'] },
  { name: 'Metformin', times: ['09:00'] },
];
const at = (hhmm: string) => new Date(`2026-12-22T${hhmm}:00`);

describe('medicines in the call', () => {
  it('asks only about doses due by now and not confirmed on the reminder', () => {
    const due = dosesToAsk(meds, [{ slot: '2026-12-22T09:00', outcome: 'missed' }], at('10:30'));
    expect(due).toEqual([
      { slot: '2026-12-22T09:00', name: 'Amlodipine' },
      { slot: '2026-12-22T09:00', name: 'Metformin' },
    ]);
    expect(dosesToAsk(meds, [{ slot: '2026-12-22T09:00', outcome: 'taken' }], at('10:30'))).toEqual([]);
  });

  it('stops asking about a medicine once answered', () => {
    const due = dosesToAsk(meds, [], at('10:30'));
    expect(medicinesToAsk(meds, due, [{ name: 'amlodipine' }]).map((m) => m.name)).toEqual(['Metformin']);
  });

  it('tells the family only when every medicine of a slot was taken', () => {
    const due = dosesToAsk(meds, [], at('10:30'));
    expect(callMedicineRows(meds, due, [{ name: 'Amlodipine', taken: true }])).toEqual([]);
    const rows = callMedicineRows(meds, due, [{ name: 'Amlodipine', taken: true }, { name: 'Metformin', taken: true }]);
    expect(rows).toEqual([{ slot: '2026-12-22T09:00', medicines: expect.arrayContaining([expect.stringContaining('Amlodipine')]), outcome: 'taken_in_call' }]);
    expect(rows[0].medicines).toHaveLength(2);
  });

  it('a later "no" wins over an earlier "yes"', () => {
    const due = dosesToAsk([meds[1]], [], at('10:30'));
    expect(callMedicineRows([meds[1]], due, [{ name: 'Metformin', taken: true }, { name: 'Metformin', taken: false }])).toEqual([]);
  });
});
