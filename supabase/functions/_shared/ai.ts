// Which AI providers the functions try, in order, and the daily budget check.
// Plain TypeScript (no Deno APIs), so Jest tests it too.

import { restHeaders } from './validate.ts';

export type Provider = { name: 'groq' | 'second'; url: string; key: string; model: string };
type Env = (name: string) => string | undefined;

const GROQ = 'https://api.groq.com/openai/v1';

/** An optional OpenAI-compatible endpoint (SECOND_LLM_* or SECOND_STT_*); null unless fully set. */
function second(env: Env, prefix: string, path: string): Provider | null {
  const base = env(`${prefix}_BASE_URL`)?.trim().replace(/\/+$/, '');
  const key = env(`${prefix}_API_KEY`)?.trim();
  const model = env(`${prefix}_MODEL`)?.trim();
  if (!base || !key || !model || !base.startsWith('https://')) return null;
  return { name: 'second', url: `${base}${path}`, key, model };
}

/** The main model, its smaller backup (each has its own free-tier limit), then the optional second provider. */
export function llmProviders(env: Env): Provider[] {
  const key = env('GROQ_API_KEY');
  const groq: Provider[] = key
    ? [env('LLM_MODEL') ?? 'openai/gpt-oss-120b', env('LLM_FALLBACK_MODEL') ?? 'openai/gpt-oss-20b'].map((model) => ({
        name: 'groq',
        url: `${GROQ}/chat/completions`,
        key,
        model,
      }))
    : [];
  const extra = second(env, 'SECOND_LLM', '/chat/completions');
  return extra ? [...groq, extra] : groq;
}

/** Whisper on Groq, then the optional second transcription endpoint. */
export function sttProviders(env: Env): Provider[] {
  const key = env('GROQ_API_KEY');
  const groq: Provider[] = key ? [{ name: 'groq', url: `${GROQ}/audio/transcriptions`, key, model: env('STT_MODEL') ?? 'whisper-large-v3-turbo' }] : [];
  const extra = second(env, 'SECOND_STT', '/audio/transcriptions');
  return extra ? [...groq, extra] : groq;
}

/**
 * The chat request for one provider. A streamed reply is read as it arrives, so it
 * goes without JSON mode (not every provider streams in JSON mode); the prompt still
 * asks for JSON only, and the phone checks the whole reply before trusting it.
 */
export function chatBody(p: Provider, messages: unknown, stream: boolean) {
  return {
    model: p.model,
    messages,
    temperature: 0.4,
    max_tokens: 1000,
    ...(stream ? { stream: true } : { response_format: { type: 'json_object' } }),
    // gpt-oss models reason before answering: keep that short so replies stay fast.
    ...(p.model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
  };
}

/** What use_ai() said, as the function's answer: null to go on. */
export function usageVerdict(status: number, result: unknown): { error: string; status: number } | null {
  if (status === 401 || status === 403) return { error: 'sign_in', status: 401 };
  if (status < 200 || status >= 300) return { error: 'usage_check', status: 502 };
  if (result === 'ok') return null;
  // ai_budget: the parent's daily budget is used up; the phone ends the call warmly.
  if (result === 'daily_limit' || result === 'ai_budget') return { error: result, status: 429 };
  return { error: 'usage_check', status: 502 };
}

/** Counts one request against the caller's cap and the parent's daily budget. */
export async function checkUsage(url: string, key: string, userToken: string, kind: 'llm' | 'stt') {
  const res = await fetch(`${url}/rest/v1/rpc/use_ai`, { method: 'POST', headers: restHeaders(key, userToken), body: JSON.stringify({ kind }) });
  return usageVerdict(res.status, await res.json().catch(() => null));
}
