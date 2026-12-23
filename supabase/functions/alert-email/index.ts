// POST /functions/v1/alert-email {alert_id}: emails an urgent alert to the family
// circle and the emergency contacts, once. Called by a database trigger when the
// alert is saved, so it needs no sign-in: it trusts only the id, reads the alert
// itself with the service key, and the database marks it sent so it never repeats.
// Without the SMTP secrets it does nothing (the app alert and push still reach the family).
import nodemailer from 'npm:nodemailer@6.9.16';

import { alertEmail, serviceKey, type ClaimedAlert } from '../_shared/alert-email.ts';
import { restHeaders } from '../_shared/validate.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (body: unknown, status = 200) => Response.json(body, { status });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const env = (n: string) => Deno.env.get(n);
  const [host, user, pass] = [env('SMTP_HOST'), env('SMTP_USER'), env('SMTP_PASS')];
  if (!host || !user || !pass) return json({ sent: 0, skipped: 'smtp_not_configured' });
  const url = env('SUPABASE_URL');
  const key = serviceKey(env);
  if (!url || !key) return json({ error: 'not_configured' }, 503);

  const body = (await req.json().catch(() => null)) as { alert_id?: unknown } | null;
  const id = body?.alert_id;
  if (typeof id !== 'string' || !UUID.test(id)) return json({ error: 'alert_id' }, 400);

  const res = await fetch(`${url}/rest/v1/rpc/claim_alert_email`, { method: 'POST', headers: restHeaders(key), body: JSON.stringify({ alert: id }) });
  if (!res.ok) return json({ error: 'claim', status: res.status }, 502);
  const alert = (await res.json()) as ClaimedAlert | null;
  if (!alert) return json({ sent: 0, skipped: 'already_sent_or_unknown' });
  if (!alert.recipients.length) return json({ sent: 0, skipped: 'no_recipients' });

  // Gmail and most providers: port 465 with TLS from the start (Supabase blocks 25 and 587).
  const port = Number(env('SMTP_PORT') ?? 465);
  const mail = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  const { subject, text } = alertEmail(alert);
  try {
    // Bcc, so contacts and family members do not see each other's addresses.
    await mail.sendMail({ from: env('ALERT_FROM') ?? user, to: env('ALERT_FROM') ?? user, bcc: alert.recipients, subject, text });
  } catch (e) {
    console.error('alert email failed', (e as Error).message);
    await fetch(`${url}/rest/v1/rpc/release_alert_email`, { method: 'POST', headers: restHeaders(key), body: JSON.stringify({ alert: id }) }).catch(() => {});
    return json({ error: 'smtp' }, 502);
  }
  return json({ sent: alert.recipients.length });
});
