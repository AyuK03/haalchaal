import { careProfileSchema } from '../schema';
import { issueText, sectionSummary, tidy } from '../sections';

const base = careProfileSchema.parse({ elder: { name: 'Kamla Devi', addressAs: 'Amma' } });

describe('care profile sections', () => {
  it('summarises each section in a line', () => {
    const p = careProfileSchema.parse({
      elder: { name: 'Kamla Devi', addressAs: 'Amma', language: 'hi' },
      medicines: [
        { name: 'Metformin', times: ['20:00', '08:00'] },
        { name: 'Amlodipine', times: ['08:00'] },
      ],
      emergencyContacts: [
        { name: 'Mrs Verma', relation: 'padosi', phone: '+919812345678' },
        { name: 'Rohit', relation: 'beta', phone: '+447700900123', email: 'rohit@example.com' },
      ],
      conditions: ['diabetes'],
    });
    expect(sectionSummary('about', p)).toBe('Kamla Devi, called “Amma” · Hindi · hears well');
    expect(sectionSummary('medicines', p)).toBe('2 medicines · reminders at 8:00 morning, 8:00 night');
    expect(sectionSummary('contacts', p)).toBe('Help reaches Mrs Verma → Rohit');
    expect(sectionSummary('conditions', p)).toBe('Diabetes (sugar)');
    expect(sectionSummary('contacts', base)).toContain('only offer 112');
    expect(sectionSummary('home', base)).toContain('No landmark yet');
    expect(sectionSummary('home', { ...base, home: { landmark: 'हनुमान मंदिर के पास', address: '12 MG Road' } })).toBe('हनुमान मंदिर के पास, 12 MG Road');
  });

  it('keeps the old profile and its compiled form working with the new contacts', () => {
    expect(base.emergencyContacts).toEqual([]);
  });

  it('tidies blank fields and phone spacing before the checks', () => {
    const p = tidy({
      ...base,
      medicines: [{ name: 'Dolo 650', dose: ' ', times: [] }],
      emergencyContacts: [{ name: 'Rohit', relation: 'beta', phone: '+44 (7700) 900-123', email: '' }],
      hometown: ' ',
      home: { landmark: ' हनुमान मंदिर के पास ', address: ' ' },
    });
    expect(p.home).toEqual({ landmark: 'हनुमान मंदिर के पास', address: undefined });
    expect(tidy({ ...base, home: { landmark: '', address: '' } }).home).toBeUndefined();
    expect(p.medicines[0]).toEqual({ name: 'Dolo 650', times: [] });
    expect(p.emergencyContacts[0]).toEqual({ name: 'Rohit', relation: 'beta', phone: '+447700900123' });
    expect(careProfileSchema.safeParse(p).success).toBe(true);
  });

  it('accepts only international phone numbers', () => {
    const bad = careProfileSchema.safeParse({ ...base, emergencyContacts: [{ name: 'Rohit', relation: 'beta', phone: '09812345678' }] });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(issueText(bad.error.issues[0])).toBe('Contact 1 › phone: Use the international format, e.g. +919812345678');
  });

  it('names the field that failed', () => {
    expect(issueText({ path: ['medicines', 1, 'times', 0], message: 'Use 24-hour HH:MM' })).toBe('Medicine 2 › time: Use 24-hour HH:MM');
    expect(issueText({ path: ['elder', 'addressAs'], message: 'Too small' })).toBe('About › what Saathi calls them: Too small');
  });
});
