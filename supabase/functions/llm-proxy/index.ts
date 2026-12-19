// POST /functions/v1/llm-proxy: the app's only route to a language model.
// The provider key lives here, never on a phone. The caller's sign-in is
// checked, and a daily cap counted, by the database (bump_usage), so this
// works whichever JWT signing system the project uses. Conversation text is
// never logged.
import { projectKey, restHeaders, validateChatRequest } from '../_shared/validate.ts';

const PROVIDER_URL = 'https://api.groq.com/openai/v1/chat/completions';

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// gpt-oss models reason before answering: keep that short so replies stay fast.
const MODEL = Deno.env.get('LLM_MODEL') ?? 'openai/gpt-oss-120b';
const REASONING = MODEL.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {};

Deno.serve(async (req) => {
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

  const res = await fetch(PROVIDER_URL, {
    method: 'POST',
    headers: { authorization: `Bearer ${providerKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      messages: checked.messages,
      temperature: 0.4,
      max_tokens: 1000,
      response_format: { type: 'json_object' },
      ...REASONING,
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!res) return json({ error: 'provider_timeout' }, 504);
  if (!res.ok) return json({ error: 'provider', status: res.status }, res.status === 429 ? 429 : 502);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) return json({ error: 'empty' }, 502);
  return json({ content });
});
