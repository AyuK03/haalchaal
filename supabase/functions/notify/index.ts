// /functions/v1/notify
//   POST {alert_id}: pushes a new alert to the family's phones (FCM) and browsers (web
//     push), once. Called by a database trigger, so it needs no sign-in: it trusts only
//     the id and reads the rest itself with the service key, like alert-email.
//   POST {ring: true}: the backup ring. Called every minute by pg_cron when a parent's
//     call time has passed; sends one FCM "ring" per due slot, and the phone rings only
//     if its own alarm did not.
//   GET: the public VAPID key, which a browser needs to subscribe.
// Without FCM_SERVICE_ACCOUNT and the VAPID secrets it sends nothing and says so.
import { serviceKey } from '../_shared/alert-email.ts';
import {
  alertNotice,
  googleAccessToken,
  inBatches,
  parseServiceAccount,
  parseVapid,
  sendFcm,
  sendWebPush,
  type SendResult,
  type ServiceAccount,
} from '../_shared/push.ts';
import { corsHeaders, restHeaders } from '../_shared/validate.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RING_BATCH = 50;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers });
const env = (n: string) => Deno.env.get(n);
const nowSec = () => Math.floor(Date.now() / 1000);

type Endpoint = { id: string; kind: 'fcm' | 'web'; token: string; p256dh: string | null; auth: string | null };
type ClaimedPush = { id: string; rule: string; severity: string; detail: string | null; created_at: string; name: string; endpoints: Endpoint[] };
type DueRing = { user_id: string; token: string; slot: string; time: string };

// Google's access token lasts an hour; reuse it while this instance stays warm.
let cached: { token: string; until: number } | null = null;
async function accessToken(sa: ServiceAccount): Promise<string | null> {
  if (cached && cached.until > nowSec() + 60) return cached.token;
  const token = await googleAccessToken(sa, nowSec());
  cached = token ? { token, until: nowSec() + 3300 } : null;
  return token;
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, OPTIONS' } });
  const sa = parseServiceAccount(env('FCM_SERVICE_ACCOUNT'));
  const vapid = parseVapid(env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'), env('VAPID_SUBJECT'));
  if (req.method === 'GET') return json({ vapidPublicKey: vapid?.publicKey ?? null }, 200, { ...cors, 'cache-control': 'public, max-age=3600' });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!sa && !vapid) return json({ sent: 0, skipped: 'not_configured' });
  const url = env('SUPABASE_URL');
  const key = serviceKey(env);
  if (!url || !key) return json({ error: 'not_configured' }, 503);
  const rpc = (name: string, args: unknown) => fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: restHeaders(key), body: JSON.stringify(args) });

  const body = (await req.json().catch(() => null)) as { alert_id?: unknown; ring?: unknown } | null;

  if (body?.ring === true) {
    if (!sa) return json({ sent: 0, skipped: 'fcm_not_configured' });
    const at = await accessToken(sa);
    if (!at) return json({ error: 'fcm_auth' }, 502);
    const res = await rpc('claim_due_rings', {});
    if (!res.ok) return json({ error: 'claim', status: res.status }, 502);
    const due = (await res.json()) as DueRing[];
    // 50 phones at a time: a minute's due rings go out in seconds, not one after another.
    const results = await inBatches(due, RING_BATCH, async (r) => {
      // Ten minutes to live: a ring that arrives later than that is no longer the daily call.
      const result = await sendFcm(sa.project_id, at, r.token, { type: 'ring', slot: r.slot, time: r.time }, 600);
      if (result === 'dead') await rpc('clear_device_token', { p_user: r.user_id });
      else if (result !== 'ok') await rpc('release_ring', { p_user: r.user_id, p_slot: r.slot });
      return result;
    });
    return json({ sent: results.filter((x) => x === 'ok').length, due: due.length });
  }

  const id = body?.alert_id;
  if (typeof id !== 'string' || !UUID.test(id)) return json({ error: 'alert_id' }, 400);
  const res = await rpc('claim_alert_push', { alert: id });
  if (!res.ok) return json({ error: 'claim', status: res.status }, 502);
  const alert = (await res.json()) as ClaimedPush | null;
  if (!alert) return json({ sent: 0, skipped: 'already_sent_or_unknown' });

  const notice = alertNotice(alert);
  const at = sa && alert.endpoints.some((e) => e.kind === 'fcm') ? await accessToken(sa) : null;
  const results = await Promise.all(
    alert.endpoints.map(async (e): Promise<SendResult | 'skipped'> => {
      if (e.kind === 'fcm') {
        if (!sa || !at) return 'skipped';
        return sendFcm(sa.project_id, at, e.token, { type: 'alert', id: alert.id, title: notice.title, body: notice.body, urgent: notice.urgent ? '1' : '0' }, 24 * 3600);
      }
      if (!vapid || !e.p256dh || !e.auth) return 'skipped';
      return sendWebPush({ endpoint: e.token, p256dh: e.p256dh, auth: e.auth }, { id: alert.id, ...notice, url: 'family' }, vapid, nowSec(), notice.urgent);
    }),
  );
  const dead = alert.endpoints.filter((_, i) => results[i] === 'dead').map((e) => e.id);
  if (dead.length) await rpc('drop_push_endpoints', { ids: dead });
  return json({ sent: results.filter((r) => r === 'ok').length, dropped: dead.length, of: alert.endpoints.length });
});
