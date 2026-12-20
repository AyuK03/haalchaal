// POST /functions/v1/llm-proxy: the app's only route to a language model.
// The provider key lives here, never on a phone. The caller's sign-in is
// checked, and a daily cap counted, by the database (bump_usage), so this
// works whichever JWT signing system the project uses. Conversation text is
// never logged.
import { corsHeaders, projectKey, restHeaders, validateChatRequest } from '../_shared/validate.ts';

const PROVIDER_URL = 'https://api.groq.com/openai/v1/chat/completions';

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// A primary and a smaller backup model: each has its own free-tier rate limit, so
// when the primary is busy (429), down or refuses the request, the backup answers.
const MODELS = [Deno.env.get('LLM_MODEL') ?? 'openai/gpt-oss-120b', Deno.env.get('LLM_FALLBACK_MODEL') ?? 'openai/gpt-oss-20b'];

/** One provider call; null when it times out. */
function callModel(model: string, messages: unknown, providerKey: string) {
  return fetch(PROVIDER_URL, {
    method: 'POST',
    headers: { authorization: `Bearer ${providerKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.4,
      max_tokens: 1000,
      response_format: { type: 'json_object' },
      // gpt-oss models reason before answering: keep that short so replies stay fast.
      ...(model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
    }),
    signal: AbortSignal.timeout(12_000),
  }).catch(() => null);
}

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
  const checked = validateChatRequest(body);
  if (!checked.ok) return json({ error: checked.error }, 400);

  const usage = await fetch(`${url}/rest/v1/rpc/bump_usage`, {
    method: 'POST',
    headers: restHeaders(key, userToken),
    body: JSON.stringify({ kind: 'llm' }),
  });
  if (usage.status === 401 || usage.status === 403) return json({ error: 'sign_in' }, 401);
  if (!usage.ok) return json({ error: 'usage_check' }, 502);
  if ((await usage.json()) !== true) return json({ error: 'daily_limit' }, 429);

  let res: Response | null = null;
  for (const model of MODELS) {
    res = await callModel(model, checked.messages, providerKey);
    if (res?.ok) break;
    // Status and the provider's error code only: the error body can echo conversation text.
    const code = res ? ((await res.json().catch(() => ({}))) as { error?: { code?: string } }).error?.code : 'timeout';
    console.warn(`provider ${model} failed: ${res?.status ?? 'timeout'} ${code ?? ''}`);
  }
  if (!res) return json({ error: 'provider_timeout' }, 504);
  if (!res.ok) return json({ error: 'provider', status: res.status }, res.status === 429 ? 429 : 502);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) return json({ error: 'empty' }, 502);
  return json({ content });
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const res = await handle(req);
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
});
