// POST /functions/v1/call-coach: after the parent's call, 2-3 things the family
// can bring up on their own call tonight. Key, sign-in and daily cap work as in
// llm-proxy. Call notes are never logged.
import { allUnanswered, buildCoachMessages, fallbackHooks, parseCoachHooks, validateCoachRequest } from '../_shared/coach.ts';
import { corsHeaders, projectKey, restHeaders } from '../_shared/validate.ts';

const PROVIDER_URL = 'https://api.groq.com/openai/v1/chat/completions';

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// gpt-oss models reason before answering: keep that short so replies stay fast.
const MODEL = Deno.env.get('LLM_MODEL') ?? 'openai/gpt-oss-120b';
const REASONING = MODEL.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {};

async function handle(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const providerKey = Deno.env.get('GROQ_API_KEY');
  const url = Deno.env.get('SUPABASE_URL');
  const key = projectKey((n) => Deno.env.get(n));
  if (!providerKey || !url || !key) return json({ error: 'not_configured' }, 503);

  const userToken = req.headers.get('authorization');
  if (!userToken?.startsWith('Bearer ')) return json({ error: 'sign_in' }, 401);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_json' }, 400);
  }
  const checked = validateCoachRequest(body);
  if (!checked.ok) return json({ error: checked.error }, 400);
  // No model call, and the reply holds only what the caller sent, so nothing is counted.
  if (allUnanswered(checked.summaries)) return json({ hooks: fallbackHooks(checked.addressAs) });

  const usage = await fetch(`${url}/rest/v1/rpc/bump_usage`, {
    method: 'POST',
    headers: restHeaders(key, userToken),
    body: JSON.stringify({ kind: 'llm' }),
  });
  if (usage.status === 401 || usage.status === 403) return json({ error: 'sign_in' }, 401);
  if (!usage.ok) return json({ error: 'usage_check' }, 502);
  if ((await usage.json()) !== true) return json({ error: 'daily_limit' }, 429);

  const res = await fetch(PROVIDER_URL, {
    method: 'POST',
    headers: { authorization: `Bearer ${providerKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      messages: buildCoachMessages(checked.addressAs, checked.summaries),
      temperature: 0.3,
      max_tokens: 800,
      response_format: { type: 'json_object' },
      ...REASONING,
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!res) return json({ error: 'provider_timeout' }, 504);
  if (!res.ok) return json({ error: 'provider', status: res.status }, res.status === 429 ? 429 : 502);
  const data = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
  const content = data?.choices?.[0]?.message?.content;
  const parsed = typeof content === 'string' ? parseCoachHooks(content) : null;
  if (!parsed?.ok) return json({ error: 'bad_reply' }, 502);
  return json({ hooks: parsed.hooks });
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const res = await handle(req);
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
});
