import { chatBody, llmProviders, streamTokens, sttProviders, tokensFrom, usageVerdict } from '../../supabase/functions/_shared/ai';

const env = (vars: Record<string, string>) => (name: string) => vars[name];

describe('provider order', () => {
  it('tries the main model, then its backup; the second provider stays off until fully set', () => {
    const list = llmProviders(env({ GROQ_API_KEY: 'g', SECOND_LLM_BASE_URL: 'https://x.example/v1' }));
    expect(list.map((p) => p.model)).toEqual(['openai/gpt-oss-120b', 'openai/gpt-oss-20b']);
  });

  it('adds the second OpenAI-compatible provider last', () => {
    const list = llmProviders(env({ GROQ_API_KEY: 'g', SECOND_LLM_BASE_URL: 'https://x.example/v1/', SECOND_LLM_API_KEY: 'k', SECOND_LLM_MODEL: 'm' }));
    expect(list[2]).toEqual({ name: 'second', url: 'https://x.example/v1/chat/completions', key: 'k', model: 'm' });
  });

  it('never sends a key over plain http', () => {
    expect(llmProviders(env({ SECOND_LLM_BASE_URL: 'http://x.example/v1', SECOND_LLM_API_KEY: 'k', SECOND_LLM_MODEL: 'm' }))).toEqual([]);
  });

  it('works with only the second provider set', () => {
    expect(sttProviders(env({ SECOND_STT_BASE_URL: 'https://s.example/v1', SECOND_STT_API_KEY: 'k', SECOND_STT_MODEL: 'w' }))).toEqual([
      { name: 'second', url: 'https://s.example/v1/audio/transcriptions', key: 'k', model: 'w' },
    ]);
  });
});

describe('chat request', () => {
  const groq = llmProviders(env({ GROQ_API_KEY: 'g' }))[0];

  it('asks for JSON mode normally', () => {
    expect(chatBody(groq, [], false)).toMatchObject({ response_format: { type: 'json_object' }, reasoning_effort: 'low' });
  });

  it('streams without JSON mode, asking for the token counts at the end', () => {
    const body = chatBody(groq, [], true);
    expect(body).toMatchObject({ stream: true, stream_options: { include_usage: true } });
    expect(body).not.toHaveProperty('response_format');
  });
});

describe('token counts from the provider', () => {
  it('reads OpenAI-style usage with cached prompt tokens, and Groq\'s x_groq.usage', () => {
    expect(tokensFrom({ usage: { prompt_tokens: 1800, completion_tokens: 90, prompt_tokens_details: { cached_tokens: 1536 } } })).toEqual({ prompt: 1800, completion: 90, cached: 1536 });
    expect(tokensFrom({ usage: null, x_groq: { usage: { prompt_tokens: 40, completion_tokens: 5 } } })).toEqual({ prompt: 40, completion: 5, cached: 0 });
    expect(tokensFrom({ choices: [] })).toBeNull();
    expect(tokensFrom({ usage: { prompt_tokens: '9', completion_tokens: 1 } })).toBeNull();
  });

  it('finds them in a stream split at any byte, once', () => {
    const events = [
      'data: {"choices":[{"delta":{"content":"नमस्ते"}}],"usage":null}',
      'data: {"choices":[],"usage":{"prompt_tokens":2100,"completion_tokens":60,"prompt_tokens_details":{"cached_tokens":2048}}}',
      'data: [DONE]',
      '',
    ].join('\n\n');
    const bytes = new TextEncoder().encode(events);
    for (const cut of [1, 7, 50, 120, bytes.length - 3]) {
      const read = streamTokens();
      const found = [read(bytes.slice(0, cut)), read(bytes.slice(cut))].filter(Boolean);
      expect(found).toEqual([{ prompt: 2100, completion: 60, cached: 2048 }]);
    }
  });
});

describe('daily budget answer', () => {
  it.each<[number, unknown, ReturnType<typeof usageVerdict>]>([
    [200, 'ok', null],
    [200, 'ai_budget', { error: 'ai_budget', status: 429 }],
    [200, 'daily_limit', { error: 'daily_limit', status: 429 }],
    [401, null, { error: 'sign_in', status: 401 }],
    [500, null, { error: 'usage_check', status: 502 }],
    [200, true, { error: 'usage_check', status: 502 }],
  ])('status %i, result %p', (status, result, verdict) => {
    expect(usageVerdict(status, result)).toEqual(verdict);
  });
});
