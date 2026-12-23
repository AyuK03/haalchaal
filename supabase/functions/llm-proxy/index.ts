// POST /functions/v1/llm-proxy: the app's only route to a language model.
// The provider keys live here, never on a phone. The caller's sign-in is
// checked, and the daily caps counted, by the database (use_ai), so this
// works whichever JWT signing system the project uses. Conversation text is
// never logged. With {"stream": true} the reply comes back as the provider's
// server-sent events, so the phone can start speaking before it is complete.
// The provider's token counts (never text) are added to the parent's day, and
// the x-model header says which model answered.
import { chatBody, checkUsage, llmProviders, recordTokens, streamTokens, tokensFrom, type Provider, type Tokens } from '../_shared/ai.ts';
import { corsHeaders, projectKey, validateChatRequest } from '../_shared/validate.ts';

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });

// Lets the token count finish after the reply has gone (Supabase's edge runtime).
const later = (p: Promise<unknown>) => (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(p);

/** One provider call; null when it times out. */
function callModel(p: Provider, messages: unknown, stream: boolean) {
  return fetch(p.url, {
    method: 'POST',
    headers: { authorization: `Bearer ${p.key}`, 'content-type': 'application/json' },
    body: JSON.stringify(chatBody(p, messages, stream)),
    signal: AbortSignal.timeout(stream ? 20_000 : 12_000),
  }).catch(() => null);
}

async function handle(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  // Main model, smaller backup, then the optional second provider: each has its own
  // free-tier limit, so when one is busy (429), down or refuses, the next answers.
  const providers = llmProviders((n) => Deno.env.get(n));
  const url = Deno.env.get('SUPABASE_URL');
  const key = projectKey((n) => Deno.env.get(n));
  if (!providers.length || !url || !key) return json({ error: 'not_configured' }, 503);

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
  const stream = (body as { stream?: unknown }).stream === true;

  const refused = await checkUsage(url, key, userToken, 'llm').catch(() => ({ error: 'usage_check', status: 502 }));
  if (refused) return json({ error: refused.error }, refused.status);

  let res: Response | null = null;
  let model = '';
  for (const p of providers) {
    res = await callModel(p, checked.messages, stream);
    model = p.model;
    if (res?.ok) break;
    // Status and the provider's error code only: the error body can echo conversation text.
    const code = res ? ((await res.json().catch(() => ({}))) as { error?: { code?: string } }).error?.code : 'timeout';
    console.warn(`provider ${p.name} ${p.model} failed: ${res?.status ?? 'timeout'} ${code ?? ''}`);
  }
  if (!res) return json({ error: 'provider_timeout' }, 504);
  if (!res.ok) return json({ error: 'provider', status: res.status }, res.status === 429 ? 429 : 502);
  const count = (t: Tokens | null) => {
    if (t) later(recordTokens(url, key, userToken, t));
  };
  if (stream && res.body) {
    const tokens = streamTokens();
    const passed = res.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, out) {
          out.enqueue(chunk);
          count(tokens(chunk));
        },
      }),
    );
    return new Response(passed, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-model': model } });
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  count(tokensFrom(data));
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) return json({ error: 'empty' }, 502);
  return json({ content }, 200, { 'x-model': model });
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const res = await handle(req);
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
});
