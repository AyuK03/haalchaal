import type { Llm } from '../agent/turn';
import { ensureSignedIn } from './client';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';

export class ProxyError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(`llm-proxy ${status} ${code}`);
  }
}

/** The conversation engine's model, through the server proxy (the provider key never reaches the phone). */
export const proxyLlm: Llm = async (messages) => {
  const token = await ensureSignedIn();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/llm-proxy`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}` },
    body: JSON.stringify({ messages }),
  });
  const body = (await res.json().catch(() => ({}))) as { content?: string; error?: string };
  if (!res.ok || typeof body.content !== 'string') throw new ProxyError(body.error ?? 'unknown', res.status);
  return body.content;
};
