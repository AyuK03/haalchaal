import { confirms } from '../../circle/roles';
import { CONSENT_POINTS, CONSENT_VERSION, consentScript, familyConsentLine, needsConsent } from '../consent';

describe('the parent hears what Saathi does', () => {
  it('greets them by name and speaks every promise, then asks', () => {
    const script = consentScript('Amma');
    expect(script.startsWith('नमस्ते Amma।')).toBe(true);
    for (const p of CONSENT_POINTS) expect(script).toContain(p.hi);
    expect(script).toContain('हाँ, ठीक है');
    expect(consentScript('  ').startsWith('नमस्ते।')).toBe(true);
  });

  it('says plainly: not a person, no recordings, "आज बात नहीं करनी", stop any time', () => {
    const all = CONSENT_POINTS.map((p) => p.hi).join(' ');
    expect(all).toContain('इंसान नहीं');
    expect(all).toContain('रिकॉर्ड');
    expect(all).toContain('आज बात नहीं करनी');
    expect(all).toContain('कभी भी साथी बंद');
  });
});

describe('when the parent must be asked', () => {
  const at = '2026-12-21T10:00:00Z';
  it('asks until a yes to the current wording', () => {
    expect(needsConsent(null)).toBe(true);
    expect(needsConsent({ state: 'declined', at, version: null, synced: true })).toBe(true);
    expect(needsConsent({ state: 'withdrawn', at, version: null, synced: false })).toBe(true);
    expect(needsConsent({ state: 'given', at, version: 'hi-0', synced: true })).toBe(true);
    expect(needsConsent({ state: 'given', at, version: CONSENT_VERSION, synced: true })).toBe(false);
  });
});

describe('what the family sees', () => {
  it('waits, then shows the date of the yes', () => {
    expect(familyConsentLine('Amma', null, null)).toEqual({ tone: 'waiting', text: expect.stringContaining("Waiting for Amma's consent") });
    const given = familyConsentLine('Amma', '2026-12-21T10:00:00Z', { event: 'given', at: '2026-12-21T10:00:00Z', version: 'hi-1' });
    expect(given.tone).toBe('given');
    expect(given.text).toContain('21 Dec 2026');
  });

  it('tells a no apart from turning Saathi off, and says reminders still ring', () => {
    const off = familyConsentLine('Papa', null, { event: 'withdrawn', at: '2026-12-22T10:00:00Z', version: null });
    expect(off.tone).toBe('off');
    expect(off.text).toContain('turned Saathi off');
    expect(off.text).toContain('medicine reminders');
    expect(familyConsentLine('Papa', null, { event: 'declined', at: '2026-12-22T10:00:00Z', version: null }).text).toContain('said no');
  });
});

describe('typed confirmation for deleting', () => {
  it('needs the parent name, any case, not blank', () => {
    expect(confirms(' amma ', 'Amma')).toBe(true);
    expect(confirms('Am', 'Amma')).toBe(false);
    expect(confirms('', '')).toBe(false);
  });
});
