// GET /functions/v1/health: the keep-alive ping. It reads the database
// through the REST API, so the free project counts as active. Public.
import { projectKey, restHeaders } from '../_shared/validate.ts';

Deno.serve(async () => {
  const url = Deno.env.get('SUPABASE_URL');
  const key = projectKey((n) => Deno.env.get(n));
  if (!url || !key) return Response.json({ ok: false, error: 'project env missing' }, { status: 500 });
  const res = await fetch(`${url}/rest/v1/rpc/health`, { method: 'POST', headers: restHeaders(key), body: '{}' });
  if (!res.ok) return Response.json({ ok: false, status: res.status }, { status: 502 });
  return Response.json(await res.json(), { headers: { 'cache-control': 'no-store' } });
});
