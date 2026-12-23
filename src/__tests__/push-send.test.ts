import { createPublicKey, generateKeyPairSync, verify, webcrypto } from 'node:crypto';

import {
  alertNotice,
  inBatches,
  b64url,
  encryptPayload,
  fcmBody,
  fromB64url,
  parseServiceAccount,
  parseVapid,
  sendFcm,
  sendWebPush,
  serviceAccountJwt,
  vapidAuthorization,
} from '../../supabase/functions/_shared/push';

const subtle = webcrypto.subtle;
if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto });

const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

async function newVapid() {
  const pair = (await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const jwk = await subtle.exportKey('jwk', pair.privateKey);
  const pub = new Uint8Array(await subtle.exportKey('raw', pair.publicKey));
  return parseVapid(b64url(pub), jwk.d!, 'mailto:owner@example.com')!;
}

const fakeFetch = (status: number, body: unknown = {}) =>
  jest.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('FCM', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const sa = {
    client_email: 'push@demo.iam.gserviceaccount.com',
    private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    project_id: 'demo',
  };

  it('reads only a complete service account', () => {
    expect(parseServiceAccount(JSON.stringify(sa))).toEqual(sa);
    expect(parseServiceAccount(JSON.stringify({ ...sa, private_key: 'nope' }))).toBeNull();
    expect(parseServiceAccount('not json')).toBeNull();
    expect(parseServiceAccount(undefined)).toBeNull();
  });

  it('signs a token Google can verify with the service account key', async () => {
    const jwt = await serviceAccountJwt(sa, 1_000);
    const [h, c, s] = jwt.split('.');
    expect(decode(h)).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(decode(c)).toMatchObject({ iss: sa.client_email, aud: 'https://oauth2.googleapis.com/token', iat: 1_000, exp: 4_600 });
    expect(verify('sha256', Buffer.from(`${h}.${c}`), publicKey, Buffer.from(s, 'base64url'))).toBe(true);
  });

  it('sends data-only, high priority, with a time limit', () => {
    expect(fcmBody('tok', { type: 'ring' }, 600)).toEqual({ message: { token: 'tok', data: { type: 'ring' }, android: { priority: 'HIGH', ttl: '600s' } } });
  });

  it('tells a gone token from a passing failure', async () => {
    expect(await sendFcm('demo', 'at', 'tok', {}, 60, fakeFetch(200))).toBe('ok');
    expect(await sendFcm('demo', 'at', 'tok', {}, 60, fakeFetch(404, { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }))).toBe('dead');
    expect(await sendFcm('demo', 'at', 'tok', {}, 60, fakeFetch(400, { error: { status: 'INVALID_ARGUMENT' } }))).toBe('dead');
    expect(await sendFcm('demo', 'at', 'tok', {}, 60, fakeFetch(503))).toBe('error');
    expect(await sendFcm('demo', 'at', 'tok', {}, 60, jest.fn(async () => Promise.reject(new Error('offline'))) as unknown as typeof fetch)).toBe('error');
  });
});

describe('web push', () => {
  it('needs both VAPID keys, well formed', async () => {
    const v = await newVapid();
    expect(parseVapid(v.publicKey, undefined, undefined)).toBeNull();
    expect(parseVapid('short', v.privateKey, undefined)).toBeNull();
    expect(parseVapid(v.publicKey, v.privateKey, undefined)?.subject).toMatch(/^mailto:/);
  });

  it('signs the VAPID header for the push service origin', async () => {
    const v = await newVapid();
    const header = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc', v, 1_000);
    const [, t, k] = header.match(/^vapid t=([^,]+), k=(.+)$/)!;
    expect(k).toBe(v.publicKey);
    const [h, c, s] = t.split('.');
    expect(decode(c)).toEqual({ aud: 'https://fcm.googleapis.com', exp: 1_000 + 12 * 3600, sub: 'mailto:owner@example.com' });
    const pub = fromB64url(v.publicKey);
    const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33)) }, format: 'jwk' });
    expect(verify('sha256', Buffer.from(`${h}.${c}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'))).toBe(true);
  });

  it('encrypts so that only the subscribed browser can read it (RFC 8291)', async () => {
    // The browser's side: its key pair and auth secret.
    const ua = (await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const uaPublic = new Uint8Array(await subtle.exportKey('raw', ua.publicKey));
    const auth = webcrypto.getRandomValues(new Uint8Array(16));
    const body = await encryptPayload({ p256dh: b64url(uaPublic), auth: b64url(auth) }, new TextEncoder().encode('{"title":"Amma"}'));

    // Decrypt as the browser would.
    const salt = body.slice(0, 16);
    expect(new DataView(body.buffer).getUint32(16)).toBe(4096);
    const asPublic = body.slice(21, 21 + body[20]);
    const asKey = await subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const shared = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
    const hkdf = async (s: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, n: number) =>
      new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: s, info }, await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
    const te = new TextEncoder();
    const ikm = await hkdf(auth, shared, Buffer.concat([te.encode('WebPush: info\0'), uaPublic, asPublic]), 32);
    const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
    const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
    const plain = new Uint8Array(
      await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), body.slice(21 + body[20])),
    );
    expect(plain[plain.length - 1]).toBe(2);
    expect(new TextDecoder().decode(plain.slice(0, -1))).toBe('{"title":"Amma"}');
  });

  it('drops a subscription the browser has ended', async () => {
    const v = await newVapid();
    const ua = (await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const sub = { endpoint: 'https://push.example/x', p256dh: b64url(new Uint8Array(await subtle.exportKey('raw', ua.publicKey))), auth: b64url(new Uint8Array(16)) };
    expect(await sendWebPush(sub, {}, v, 1, true, fakeFetch(201))).toBe('ok');
    expect(await sendWebPush(sub, {}, v, 1, true, fakeFetch(410))).toBe('dead');
    expect(await sendWebPush(sub, {}, v, 1, true, fakeFetch(429))).toBe('error');
  });
});

describe('alertNotice', () => {
  const base = { severity: 'high', detail: null, created_at: '2026-12-21T05:00:00Z', name: 'Kamla Devi' };
  it('makes a Help press urgent and carries the location', () => {
    const n = alertNotice({ ...base, rule: 'help_button', severity: 'critical', detail: 'Location: https://maps.google.com/?q=1,2' });
    expect(n).toEqual({ title: 'URGENT: Kamla Devi pressed the Help button', body: 'Location: https://maps.google.com/?q=1,2', urgent: true });
  });
  it('keeps other alerts calm', () => {
    expect(alertNotice({ ...base, rule: 'scam' })).toMatchObject({ body: 'Open HaalChaal to see more.', urgent: false });
    expect(alertNotice({ ...base, rule: 'emergency', severity: 'critical' }).body).toBe('Please call Kamla Devi now.');
  });
});

describe('backup rings in batches', () => {
  it('handles every phone once, at most `size` at a time, in order', async () => {
    let live = 0;
    let most = 0;
    const out = await inBatches([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      live++;
      most = Math.max(most, live);
      await new Promise((r) => setTimeout(r, 1));
      live--;
      return n * 10;
    });
    expect(out).toEqual([10, 20, 30, 40, 50, 60, 70]);
    expect(most).toBe(3);
  });
});
