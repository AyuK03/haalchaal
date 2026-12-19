// POST /functions/v1/stt: one spoken turn (audio file) -> Hindi text.
// Whisper on the provider, key kept here; sign-in and a daily cap checked by
// the database; the audio is passed through and never stored or logged.
import { corsHeaders, projectKey, restHeaders } from '../_shared/validate.ts';

const PROVIDER_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const MODEL = Deno.env.get('STT_MODEL') ?? 'whisper-large-v3-turbo';
const MAX_BYTES = 4 * 1024 * 1024; // about two minutes of speech: one turn is far shorter

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

async function handle(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const providerKey = Deno.env.get('GROQ_API_KEY');
  const url = Deno.env.get('SUPABASE_URL');
  const key = projectKey((n) => Deno.env.get(n));
  if (!providerKey || !url || !key) return json({ error: 'not_configured' }, 503);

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

  const usage = await fetch(`${url}/rest/v1/rpc/bump_usage`, {
    method: 'POST',
    headers: restHeaders(key, userToken),
    body: JSON.stringify({ kind: 'stt' }),
  });
  if (usage.status === 401 || usage.status === 403) return json({ error: 'sign_in' }, 401);
  if (!usage.ok) return json({ error: 'usage_check' }, 502);
  if ((await usage.json()) !== true) return json({ error: 'daily_limit' }, 429);

  const out = new FormData();
  out.append('file', file, file.name || 'speech.m4a');
  out.append('model', MODEL);
  out.append('language', 'hi'); // Hindi and Hinglish; the safety lexicon reads both scripts
  out.append('response_format', 'json');
  out.append('temperature', '0');
  const res = await fetch(PROVIDER_URL, {
    method: 'POST',
    headers: { authorization: `Bearer ${providerKey}` },
    body: out,
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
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
