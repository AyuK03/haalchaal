import type { ChatMessage } from '../agent/turn';
import type { Provider } from './router';

// One adapter for every provider that speaks the OpenAI chat API (Groq,
// Cerebras, OpenRouter, Cloudflare Workers AI and others). Swapping providers
// is configuration, not code. Plain fetch, so the same file runs in the app,
// in Node evals and in a Deno edge function.

export type OpenAICompatibleConfig = {
  name: string;
  baseUrl: string; // e.g. https://api.groq.com/openai/v1
  apiKey: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean; // send response_format: json_object where supported
  extraBody?: Record<string, unknown>; // provider-specific options, e.g. reasoning_effort
  fetchImpl?: typeof fetch;
};

export function openAICompatible(cfg: OpenAICompatibleConfig): Provider<ChatMessage[], string> {
  const doFetch = cfg.fetchImpl ?? fetch;
  return {
    name: cfg.name,
    async run(messages, signal) {
      const res = await doFetch(`${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        signal,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify({
          model: cfg.model,
          messages,
          temperature: cfg.temperature ?? 0.4,
          max_tokens: cfg.maxTokens ?? 350,
          ...(cfg.jsonMode === false ? {} : { response_format: { type: 'json_object' } }),
          ...cfg.extraBody,
        }),
      });
      if (!res.ok) {
        // Status only: response bodies can echo the request, which holds conversation text.
        throw new Error(`${cfg.name} HTTP ${res.status}`);
      }
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const content = data.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || !content.trim()) throw new Error(`${cfg.name} returned no content`);
      return content;
    },
  };
}
