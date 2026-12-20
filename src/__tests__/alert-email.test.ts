import { alertEmail, serviceKey } from '../../supabase/functions/_shared/alert-email';

const base = { severity: 'critical', detail: null, created_at: '2026-12-21T03:35:00Z', name: 'Kamla Devi', recipients: ['rohit@example.com'] };

describe('alert email', () => {
  it('says who pressed Help, when in India time, and where', () => {
    const mail = alertEmail({ ...base, rule: 'help_button', detail: 'Location (within 18 m): https://maps.google.com/?q=26.84669,80.94617' });
    expect(mail.subject).toBe('URGENT: Kamla Devi pressed the Help button');
    expect(mail.text).toContain('at 21 Dec 2026, 9:05 am (India time)');
    expect(mail.text).toContain('https://maps.google.com/?q=26.84669,80.94617');
    expect(mail.text).toContain('Please call Kamla Devi now.');
  });

  it('is calm for a callback request', () => {
    const mail = alertEmail({ ...base, rule: 'callback_request', severity: 'info' });
    expect(mail.subject).toBe('Kamla Devi asked Saathi for you to call');
    expect(mail.text).toContain('when you can');
  });

  it('finds the service key in either form', () => {
    expect(serviceKey((n) => ({ SUPABASE_SERVICE_ROLE_KEY: 'jwt' })[n])).toBe('jwt');
    expect(serviceKey((n) => ({ SUPABASE_SECRET_KEYS: '{"default":"sb_secret_x"}' })[n])).toBe('sb_secret_x');
    expect(serviceKey(() => undefined)).toBeUndefined();
  });
});
