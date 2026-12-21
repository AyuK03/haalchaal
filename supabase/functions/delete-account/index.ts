// POST /functions/v1/delete-account
//   {scope: "account"}            removes the caller's sign-in and what only they held
//   {scope: "elder", elder_id}    a family admin deletes everything about their parent
// Who may do what is decided by the database, with the caller's own sign-in
// (prepare_account_deletion, delete_elder_data). Only then does this function use
// the service key: to remove voice-note files, and the sign-in itself. No rate
// limit beyond that: each call is one-shot (the account or parent is gone after
// it) and costs no provider quota.
import { bucketPaths, NOTES_BUCKET, validateDeleteRequest } from '../_shared/delete-account.ts';
import { serviceKey } from '../_shared/alert-email.ts';
import { corsHeaders, projectKey, restHeaders } from '../_shared/validate.ts';

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** Removes voice-note files; a project without a notes bucket simply has none. Never throws. */
async function removeFiles(url: string, key: string, paths: string[], folder?: string): Promise<number> {
  const names = [...paths];
  if (folder) {
    // Files under the parent's folder that no note row points to (an upload cut short).
    const listed = await fetch(`${url}/storage/v1/object/list/${NOTES_BUCKET}`, {
      method: 'POST',
      headers: restHeaders(key),
      body: JSON.stringify({ prefix: `${folder}/`, limit: 1000 }),
    }).catch(() => null);
    if (listed?.ok) {
      const items = (await listed.json().catch(() => [])) as { name?: string; id?: string | null }[];
      for (const i of items) if (i.name && i.id) names.push(`${folder}/${i.name}`);
    }
  }
  const clean = bucketPaths(names);
  if (!clean.length) return 0;
  const res = await fetch(`${url}/storage/v1/object/${NOTES_BUCKET}`, {
    method: 'DELETE',
    headers: restHeaders(key),
    body: JSON.stringify({ prefixes: clean }),
  }).catch(() => null);
  return res?.ok ? clean.length : 0;
}

async function handle(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const env = (n: string) => Deno.env.get(n);
  const url = env('SUPABASE_URL');
  const key = projectKey(env);
  const service = serviceKey(env);
  if (!url || !key || !service) return json({ error: 'not_configured' }, 503);

  const userToken = req.headers.get('authorization');
  if (!userToken?.startsWith('Bearer ')) return json({ error: 'sign_in' }, 401);

  const checked = validateDeleteRequest(await req.json().catch(() => null));
  if (!checked.ok) return json({ error: checked.error }, 400);
  const request = checked.request;

  // Whose sign-in this is, checked by the auth server.
  const who = await fetch(`${url}/auth/v1/user`, { headers: restHeaders(key, userToken) }).catch(() => null);
  if (!who?.ok) return json({ error: 'sign_in' }, 401);
  const user = (await who.json()) as { id?: string };
  if (!user.id) return json({ error: 'sign_in' }, 401);

  if (request.scope === 'elder') {
    const res = await fetch(`${url}/rest/v1/rpc/delete_elder_data`, {
      method: 'POST',
      headers: restHeaders(key, userToken),
      body: JSON.stringify({ elder: request.elderId }),
    });
    if (res.status === 401 || res.status === 403) return json({ error: 'not_allowed' }, 403);
    if (!res.ok) return json({ error: 'delete_failed', status: res.status }, 502);
    const files = await removeFiles(url, service, bucketPaths(await res.json()), request.elderId);
    return json({ deleted: 'elder', files });
  }

  const prep = await fetch(`${url}/rest/v1/rpc/prepare_account_deletion`, { method: 'POST', headers: restHeaders(key, userToken), body: '{}' });
  if (prep.status === 401 || prep.status === 403) return json({ error: 'sign_in' }, 401);
  if (!prep.ok) return json({ error: 'delete_failed', status: prep.status }, 502);
  const prepared = (await prep.json()) as { families_deleted?: number; paths?: unknown };
  const files = await removeFiles(url, service, bucketPaths(prepared.paths));

  const gone = await fetch(`${url}/auth/v1/admin/users/${user.id}`, { method: 'DELETE', headers: restHeaders(service) }).catch(() => null);
  if (!gone?.ok) return json({ error: 'auth_delete_failed', status: gone?.status ?? 0 }, 502);
  return json({ deleted: 'account', families_deleted: prepared.families_deleted ?? 0, files });
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const res = await handle(req);
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
});
