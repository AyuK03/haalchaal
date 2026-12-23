// Sending push messages with WebCrypto only (no SDKs): Firebase Cloud Messaging for
// Android phones, and standard web push (VAPID, RFC 8291 encryption) for browsers.
// Plain TypeScript (no Deno APIs), so Jest tests it too.
import { alertEmail, type ClaimedAlert } from './alert-email.ts';

export type ServiceAccount = { client_email: string; private_key: string; project_id: string };
export type Vapid = { publicKey: string; privateKey: string; subject: string };
export type WebSubscription = { endpoint: string; p256dh: string; auth: string };
/** dead: the token or subscription is gone for good and should be dropped. */
export type SendResult = 'ok' | 'dead' | 'error';

const enc = new TextEncoder();

export function b64url(bytes: Uint8Array | ArrayBuffer): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const raw = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

const jwtPart = (o: unknown) => b64url(enc.encode(JSON.stringify(o)));

/** The service account from the FCM_SERVICE_ACCOUNT secret (the JSON file Firebase gives), or null. */
export function parseServiceAccount(raw: string | undefined): ServiceAccount | null {
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw) as Partial<ServiceAccount>;
    return sa.client_email && sa.private_key?.includes('PRIVATE KEY') && sa.project_id
      ? { client_email: sa.client_email, private_key: sa.private_key, project_id: sa.project_id }
      : null;
  } catch {
    return null;
  }
}

/** The VAPID keys from the secrets, or null if either is missing or malformed. */
export function parseVapid(publicKey: string | undefined, privateKey: string | undefined, subject: string | undefined): Vapid | null {
  if (!publicKey || !privateKey) return null;
  try {
    if (fromB64url(publicKey).length !== 65 || fromB64url(privateKey).length !== 32) return null;
  } catch {
    return null;
  }
  return { publicKey, privateKey, subject: subject || 'mailto:haalchaal@example.com' };
}

/** A signed RS256 token that Google exchanges for an access token. */
export async function serviceAccountJwt(sa: ServiceAccount, nowSec: number): Promise<string> {
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const unsigned = `${jwtPart({ alg: 'RS256', typ: 'JWT' })}.${jwtPart({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600,
  })}`;
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(unsigned));
  return `${unsigned}.${b64url(sig)}`;
}

export async function googleAccessToken(sa: ServiceAccount, nowSec: number, fetchFn: typeof fetch = fetch): Promise<string | null> {
  const res = await fetchFn('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${await serviceAccountJwt(sa, nowSec)}`,
  }).catch(() => null);
  if (!res?.ok) return null;
  return ((await res.json()) as { access_token?: string }).access_token ?? null;
}

/**
 * A data-only message, so the app's own code shows it (its channel, its sound) even
 * when the app is closed. High priority wakes a phone in Doze; `ttlSeconds` drops a
 * message that would arrive too late to matter.
 */
export function fcmBody(token: string, data: Record<string, string>, ttlSeconds: number) {
  return { message: { token, data, android: { priority: 'HIGH', ttl: `${ttlSeconds}s` } } };
}

export async function sendFcm(
  projectId: string,
  accessToken: string,
  token: string,
  data: Record<string, string>,
  ttlSeconds: number,
  fetchFn: typeof fetch = fetch,
): Promise<SendResult> {
  const res = await fetchFn(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify(fcmBody(token, data, ttlSeconds)),
  }).catch(() => null);
  if (!res) return 'error';
  if (res.ok) return 'ok';
  // UNREGISTERED (404): the app was removed or its token replaced. INVALID_ARGUMENT
  // (400) for a token: it was never valid. Neither will ever work again.
  const err = ((await res.json().catch(() => ({}))) as { error?: { status?: string; details?: { errorCode?: string }[] } }).error;
  const code = err?.details?.find((d) => d.errorCode)?.errorCode ?? err?.status;
  return res.status === 404 || code === 'UNREGISTERED' || (res.status === 400 && code === 'INVALID_ARGUMENT') ? 'dead' : 'error';
}

async function vapidKey(v: Vapid): Promise<CryptoKey> {
  const pub = fromB64url(v.publicKey);
  return crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', d: v.privateKey, x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33, 65)), ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
}

/** The Authorization header that proves the message comes from this server (RFC 8292). */
export async function vapidAuthorization(endpoint: string, v: Vapid, nowSec: number): Promise<string> {
  const unsigned = `${jwtPart({ typ: 'JWT', alg: 'ES256' })}.${jwtPart({ aud: new URL(endpoint).origin, exp: nowSec + 12 * 3600, sub: v.subject })}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await vapidKey(v), enc.encode(unsigned));
  return `vapid t=${unsigned}.${b64url(sig)}, k=${v.publicKey}`;
}

async function hkdf(salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}

/**
 * Encrypts a payload for one browser subscription (RFC 8291, aes128gcm): only that
 * browser can read it, so the push service in between never sees the alert.
 */
export async function encryptPayload(sub: Pick<WebSubscription, 'p256dh' | 'auth'>, payload: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const uaPublic = fromB64url(sub.p256dh);
  const authSecret = fromB64url(sub.auth);
  const local = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // One record: the payload, then the 0x02 "last record" delimiter.
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(payload, new Uint8Array([2]))));
  const header = new Uint8Array(21 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, sealed) as Uint8Array<ArrayBuffer>;
}

export async function sendWebPush(sub: WebSubscription, payload: unknown, v: Vapid, nowSec: number, urgent: boolean, fetchFn: typeof fetch = fetch): Promise<SendResult> {
  const res = await fetchFn(sub.endpoint, {
    method: 'POST',
    headers: {
      authorization: await vapidAuthorization(sub.endpoint, v, nowSec),
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: String(24 * 3600),
      urgency: urgent ? 'high' : 'normal',
    },
    body: await encryptPayload(sub, enc.encode(JSON.stringify(payload))),
  }).catch(() => null);
  if (!res) return 'error';
  if (res.ok) return 'ok';
  return res.status === 404 || res.status === 410 ? 'dead' : 'error';
}

/** What a family member's phone or browser shows for an alert: the email's subject line, and what to do. */
export function alertNotice(a: Omit<ClaimedAlert, 'recipients'>): { title: string; body: string; urgent: boolean } {
  const urgent = a.severity === 'critical' || a.rule === 'help_button';
  return {
    title: alertEmail({ ...a, recipients: [] }).subject,
    body: a.detail || (urgent ? `Please call ${a.name} now.` : 'Open HaalChaal to see more.'),
    urgent,
  };
}

/** Runs `fn` over `items` a batch at a time: fast for many phones, without flooding the push service. */
export async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}
