import { openAICompatible } from '../openai';

const ok = (content: string) =>
  ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content } }] }) }) as unknown as Response;

describe('openAICompatible', () => {
  it('posts an OpenAI-style chat request and returns the content', async () => {
    const calls: [string, RequestInit][] = [];
    const p = openAICompatible({
      name: 'groq',
      baseUrl: 'https://api.example.com/openai/v1/',
      apiKey: 'k',
      model: 'm',
      fetchImpl: (async (url: string, init: RequestInit) => {
        calls.push([url, init]);
        return ok('{"reply":"hi"}');
      }) as unknown as typeof fetch,
    });
    const out = await p.run([{ role: 'user', content: 'namaste' }], new AbortController().signal);
    expect(out).toBe('{"reply":"hi"}');
    expect(calls[0][0]).toBe('https://api.example.com/openai/v1/chat/completions');
    const body = JSON.parse(String(calls[0][1].body));
    expect(body).toMatchObject({ model: 'm', response_format: { type: 'json_object' } });
    expect((calls[0][1].headers as Record<string, string>).authorization).toBe('Bearer k');
  });

  it('reports an HTTP error by status only, never the body', async () => {
    const p = openAICompatible({
      name: 'groq',
      baseUrl: 'https://x',
      apiKey: 'k',
      model: 'm',
      fetchImpl: (async () => ({ ok: false, status: 429, json: async () => ({ echo: 'secret conversation' }) })) as unknown as typeof fetch,
    });
    await expect(p.run([], new AbortController().signal)).rejects.toThrow('groq HTTP 429');
  });

  it('can leave out JSON mode for providers that lack it', async () => {
    let body: Record<string, unknown> = {};
    const p = openAICompatible({
      name: 'or',
      baseUrl: 'https://x',
      apiKey: 'k',
      model: 'm',
      jsonMode: false,
      fetchImpl: (async (_u: string, init: RequestInit) => {
        body = JSON.parse(String(init.body));
        return ok('{}');
      }) as unknown as typeof fetch,
    });
    await p.run([], new AbortController().signal);
    expect(body.response_format).toBeUndefined();
  });
});
