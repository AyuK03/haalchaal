// POST /functions/v1/stt: one spoken turn (audio file) -> Hindi text.
// Whisper on the provider (then the optional second endpoint), keys kept here;
// sign-in, a daily cap and the parent's budget checked by the database; the
// audio is passed through and never stored or logged.
import { checkUsage, sttProviders, type Provider } from '../_shared/ai.ts';
import { corsHeaders, projectKey } from '../_shared/validate.ts';

const MAX_BYTES = 4 * 1024 * 1024; // about two minutes of speech: one turn is far shorter

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** One transcription request; null when it times out. */
function transcribe(p: Provider, file: File) {
  const out = new FormData();
  out.append('file', file, file.name || 'speech.m4a');
  out.append('model', p.model);
  out.append('language', 'hi'); // Hindi and Hinglish; the safety lexicon reads both scripts
  out.append('response_format', 'json');
  out.append('temperature', '0');
  return fetch(p.url, { method: 'POST', headers: { authorization: `Bearer ${p.key}` }, body: out, signal: AbortSignal.timeout(20_000) }).catch(() => null);
}

async function handle(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const providers = sttProviders((n) => Deno.env.get(n));
  const url = Deno.env.get('SUPABASE_URL');
  const key = projectKey((n) => Deno.env.get(n));
  if (!providers.length || !url || !key) return json({ error: 'not_configured' }, 503);

  const userToken = req.headers.get('authorization');
  if (!userToken?.startsWith('Bearer ')) return json({ error: 'sign_in' }, 401);

  let file: File;
  try {
    const form = await req.formData();
    const f = form.get('file');
    if (!(f instanceof File)) return json({ error: 'no_audio' }, 400);
    file = f;
  } catch {
    return json({ error: 'bad_form' }, 400);
  }
  if (file.size === 0 || file.size > MAX_BYTES) return json({ error: 'audio_size' }, 413);

  const refused = await checkUsage(url, key, userToken, 'stt').catch(() => ({ error: 'usage_check', status: 502 }));
  if (refused) return json({ error: refused.error }, refused.status);

  let res: Response | null = null;
  for (const p of providers) {
    res = await transcribe(p, file);
    if (res?.ok) break;
    console.warn(`provider ${p.name} ${p.model} failed: ${res?.status ?? 'timeout'}`);
  }
  if (!res) return json({ error: 'provider_timeout' }, 504);
  if (!res.ok) return json({ error: 'provider', status: res.status }, res.status === 429 ? 429 : 502);
  const data = (await res.json()) as { text?: string };
  return json({ text: (data.text ?? '').trim() });
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const res = await handle(req);
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
});
