import { coachNames, privateCoachRequest } from '../coachPrivacy';
import type { SummaryRow } from '../fromRows';

const rows: SummaryRow[] = [
  { slot: '2026-12-23T05:00:00Z', status: 'answered', mood: 'good', outing: 'Temple with Mrs Verma', people_met: ['Mrs Verma'], concerns: ['Rohit ko call 9876543210'], summary: 'Kamla Devi met Mrs Verma.', minutes: 6 },
];

describe('the call coach request', () => {
  it('sends no names or phone numbers, and puts names back into the hooks', () => {
    const names = coachNames({ elder: { name: 'Kamla Devi' }, people: [{ name: 'Rohit' }], emergencyContacts: [] } as never, rows);
    const req = privateCoachRequest('Amma', rows, names);
    const sent = JSON.stringify(req.body);
    expect(sent).not.toMatch(/Verma|Kamla|Rohit|9876543210/);
    expect(sent).toContain('Amma');
    const p = sent.match(/\[P\d\]/)![0];
    expect(req.restore(`Ask about ${p}`)).toMatch(/Ask about (Mrs Verma|Kamla Devi|Rohit)/);
  });
});
