import { compileProfile, medicinesDue } from '../compile';

const elder = { name: 'Kamla Devi', addressAs: 'Amma' };

describe('compileProfile', () => {
  it('allows no health words at all when the family entered nothing', () => {
    const c = compileProfile({ elder });
    expect(c.conditions).toEqual([]);
    expect(c.allowedHealthTerms.size).toBe(0);
    expect(c.lifeTopics.length).toBeGreaterThan(0);
  });

  it('allows only the entered condition', () => {
    const c = compileProfile({ elder, conditions: ['diabetes'] });
    expect(c.allowedHealthTerms.has('sugar')).toBe(true);
    expect(c.allowedHealthTerms.has('bp')).toBe(false);
    expect(c.allowedHealthTerms.has('dawai')).toBe(false); // no medicines listed
  });

  it("adds a medicine's condition even if the box was not ticked", () => {
    const c = compileProfile({
      elder,
      medicines: [{ name: 'Telmisartan 40', times: ['09:00'], forCondition: 'hypertension' }],
    });
    expect(c.conditions).toContain('hypertension');
    expect(c.allowedHealthTerms.has('bp')).toBe(true);
    expect(c.allowedHealthTerms.has('telmisartan')).toBe(true);
    expect(c.allowedHealthTerms.has('goli')).toBe(true);
  });

  it('allows a listed brand name typed with its strength', () => {
    const c = compileProfile({ elder, medicines: [{ name: 'Dolo 650', times: [] }] });
    expect(c.allowedHealthTerms.has('dolo')).toBe(true);
    expect(c.allowedHealthTerms.has('paracetamol')).toBe(false);
  });

  it('slows speech for reduced hearing', () => {
    const normal = compileProfile({ elder });
    const reduced = compileProfile({ elder: { ...elder, hearing: 'low' } });
    expect(reduced.speech.rate).toBeLessThan(normal.speech.rate);
  });

  it('collects private names for redaction', () => {
    const c = compileProfile({ elder, people: [{ name: 'Rohit', relation: 'beta' }] });
    expect(c.privateNames).toEqual(['Kamla Devi', 'Rohit']);
  });

  it('rejects malformed input at the trust boundary', () => {
    expect(() => compileProfile({ elder, callTimes: ['25:00'] })).toThrow();
    expect(() => compileProfile({ elder: { name: '', addressAs: 'Amma' } })).toThrow();
  });
});

describe('medicinesDue', () => {
  const c = compileProfile({
    elder,
    medicines: [
      { name: 'Metformin', times: ['08:00', '20:00'], forCondition: 'diabetes' },
      { name: 'Amlodipine', times: ['14:00'], forCondition: 'hypertension' },
    ],
  });
  const names = (xs: { name: string }[]) => xs.map((m) => m.name);

  it('asks only about doses since the last call', () => {
    expect(names(medicinesDue(c, '10:30', '19:00'))).toEqual(['Amlodipine']);
  });

  it('handles a window that crosses midnight', () => {
    expect(names(medicinesDue(c, '19:00', '10:30'))).toEqual(['Metformin']);
  });

  it('covers the whole morning on the first call', () => {
    expect(names(medicinesDue(c, null, '10:30'))).toEqual(['Metformin']);
  });
});
