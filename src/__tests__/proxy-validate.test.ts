import { LIMITS, projectKey, restHeaders, validateChatRequest } from '../../supabase/functions/_shared/validate';

describe('llm-proxy request checks', () => {
  it('accepts a normal conversation', () => {
    const r = validateChatRequest({ messages: [{ role: 'system', content: 'x' }, { role: 'user', content: 'namaste' }] });
    expect(r).toEqual({ ok: true, messages: [{ role: 'system', content: 'x' }, { role: 'user', content: 'namaste' }] });
  });

  it.each<[unknown, string]>([
    [null, 'not an object'],
    [{ messages: [] }, 'no messages'],
    [{ messages: [{ role: 'tool', content: 'x' }] }, 'unknown role'],
    [{ messages: [{ role: 'user', content: 42 }] }, 'non-text content'],
    [{ messages: [{ role: 'user', content: 'x'.repeat(LIMITS.perMessage + 1) }] }, 'one huge message'],
    [{ messages: Array.from({ length: 6 }, () => ({ role: 'user', content: 'x'.repeat(11_000) })) }, 'too long overall'],
    [{ messages: Array.from({ length: LIMITS.messages + 1 }, () => ({ role: 'user', content: 'x' })) }, 'too many messages'],
  ])('rejects %#: %s', (body: unknown) => {
    expect(validateChatRequest(body).ok).toBe(false);
  });

  it('drops extra fields so nothing else reaches the provider', () => {
    const r = validateChatRequest({ messages: [{ role: 'user', content: 'hi', name: 'x', tool_calls: [] }] });
    expect(r).toEqual({ ok: true, messages: [{ role: 'user', content: 'hi' }] });
  });
});

describe('project keys', () => {
  it('prefers the legacy anon key, else the first publishable key', () => {
    expect(projectKey((n) => ({ SUPABASE_ANON_KEY: 'eyJ.legacy' })[n])).toBe('eyJ.legacy');
    expect(projectKey((n) => ({ SUPABASE_PUBLISHABLE_KEYS: '{"default":"sb_publishable_x"}' })[n])).toBe('sb_publishable_x');
    expect(projectKey(() => undefined)).toBeUndefined();
  });

  it('sends new-style keys only as apikey, and the user token when given', () => {
    expect(restHeaders('sb_publishable_x')).toEqual({ apikey: 'sb_publishable_x', 'content-type': 'application/json' });
    expect(restHeaders('eyJ.legacy').authorization).toBe('Bearer eyJ.legacy');
    expect(restHeaders('sb_publishable_x', 'Bearer user').authorization).toBe('Bearer user');
  });
});

describe('CORS for the web demo', () => {
  it('allows the demo origin and nothing else', () => {
    const { corsHeaders } = jest.requireActual('../../supabase/functions/_shared/validate');
    expect(corsHeaders('https://ayuk03.github.io')['access-control-allow-origin']).toBe('https://ayuk03.github.io');
    expect(corsHeaders('https://evil.example')).toEqual({});
    expect(corsHeaders(null)).toEqual({});
  });
});
