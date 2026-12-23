// Request checks shared by the edge functions. Plain TypeScript (no Deno
// APIs), so Jest tests it too. The proxy accepts only what the app sends.

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

const ROLES = new Set(['system', 'user', 'assistant']);
export const LIMITS = { messages: 60, perMessage: 12_000, total: 60_000 };

export function validateChatRequest(body: unknown): { ok: true; messages: ChatMessage[] } | { ok: false; error: string } {
  if (typeof body !== 'object' || body === null) return { ok: false, error: 'body must be an object' };
  const messages = (body as { messages?: unknown }).messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > LIMITS.messages) {
    return { ok: false, error: `messages must be 1-${LIMITS.messages} items` };
  }
  let total = 0;
  const clean: ChatMessage[] = [];
  for (const m of messages) {
    if (typeof m !== 'object' || m === null) return { ok: false, error: 'each message must be an object' };
    const { role, content } = m as { role?: unknown; content?: unknown };
    if (typeof role !== 'string' || !ROLES.has(role)) return { ok: false, error: 'bad role' };
    if (typeof content !== 'string' || content.length > LIMITS.perMessage) return { ok: false, error: 'bad content' };
    total += content.length;
    clean.push({ role: role as ChatMessage['role'], content });
  }
  if (total > LIMITS.total) return { ok: false, error: 'conversation too long' };
  return { ok: true, messages: clean };
}

/** The key a function uses to call the project's own REST API. */
export function projectKey(env: (name: string) => string | undefined): string | undefined {
  const legacy = env('SUPABASE_ANON_KEY');
  if (legacy) return legacy;
  const publishable = env('SUPABASE_PUBLISHABLE_KEYS');
  if (!publishable) return undefined;
  try {
    const parsed = JSON.parse(publishable) as Record<string, string>;
    return Object.values(parsed)[0];
  } catch {
    return undefined;
  }
}

/** New-style keys (sb_…) go in `apikey` only; legacy JWT keys also as the bearer. */
export function restHeaders(key: string, userToken?: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key, 'content-type': 'application/json' };
  if (userToken) headers.authorization = userToken;
  else if (!key.startsWith('sb_')) headers.authorization = `Bearer ${key}`;
  return headers;
}

// The web demo calls the functions from the browser; the app does not need CORS.
const ALLOWED_ORIGINS = ['https://ayuk03.github.io', 'http://localhost:8081', 'http://localhost:19006'];

export function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !ALLOWED_ORIGINS.includes(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-expose-headers': 'x-model',
    vary: 'origin',
  };
}
