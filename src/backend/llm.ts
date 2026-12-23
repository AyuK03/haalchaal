import { fetch as streamingFetch } from 'expo/fetch';

import type { Llm } from '../agent/turn';
import { sseReader, type StreamLlm } from '../voice/stream';
import { ensureSignedIn } from './client';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';

export class ProxyError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(`llm-proxy ${status} ${code}`);
  }
}

/** A limit the server set on purpose: trying again the other way would only count twice. */
export const isLimit = (e: unknown) => e instanceof ProxyError && ['daily_limit', 'ai_budget', 'sign_in'].includes(e.code);

const headers = (token: string) => ({ 'content-type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}` });

// Which models answered (the proxy's x-model header), in order of first use, for the call's trace.
const answeredBy: string[] = [];
const noteModel = (res: { headers: { get(name: string): string | null } }) => {
  const m = res.headers.get('x-model');
  if (m && !answeredBy.includes(m)) answeredBy.push(m);
};
/** The models that answered since the last call to this, which empties the list. */
export const takeModels = () => answeredBy.splice(0);

/** The conversation engine's model, through the server proxy (the provider key never reaches the phone). */
export const proxyLlm: Llm = async (messages) => {
  const token = await ensureSignedIn();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/llm-proxy`, { method: 'POST', headers: headers(token), body: JSON.stringify({ messages }) });
  const body = (await res.json().catch(() => ({}))) as { content?: string; error?: string };
  if (!res.ok || typeof body.content !== 'string') throw new ProxyError(body.error ?? 'unknown', res.status);
  noteModel(res);
  return body.content;
};

/** The same model, streamed: `onText` sees the reply as it arrives (expo/fetch streams response bodies). */
export const streamProxyLlm: StreamLlm = async (messages, onText) => {
  const token = await ensureSignedIn();
  const res = await streamingFetch(`${SUPABASE_URL}/functions/v1/llm-proxy`, {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ messages, stream: true }),
  });
  if (!res.ok || !res.body || !res.headers.get('content-type')?.includes('text/event-stream')) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ProxyError(body.error ?? 'unknown', res.status);
  }
  noteModel(res);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const sse = sseReader();
  let text = '';
  while (!sse.done) {
    const { value, done } = await reader.read();
    if (done) break;
    const piece = sse.push(decoder.decode(value, { stream: true }));
    if (piece) onText((text += piece));
  }
  void reader.cancel().catch(() => {});
  // A stream cut short could still hold a valid-looking start: let the normal request answer.
  if (!sse.done || !text.trim()) throw new ProxyError('stream_cut', 502);
  return text;
};
