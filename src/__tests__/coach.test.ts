import {
  COACH_LIMITS,
  allUnanswered,
  buildCoachMessages,
  fallbackHooks,
  parseCoachHooks,
  validateCoachRequest,
  type DaySummary,
} from '../../supabase/functions/_shared/coach';

const today: DaySummary = {
  status: 'answered',
  mood: 'good',
  outing: 'mandir',
  people_met: ['Sharma aunty'],
  concerns: ['knee pain'],
  summary: 'Went to the mandir with Sharma aunty and made kheer for the grandchildren.',
};
const missed: DaySummary = { status: 'missed' };

describe('call-coach request checks', () => {
  it('accepts a normal request, trims, and drops unknown fields', () => {
    const r = validateCoachRequest({ addressAs: ' Amma ', summaries: [{ ...today, phone: '98xxxxxx' }], extra: 1 });
    expect(r).toEqual({ ok: true, addressAs: 'Amma', summaries: [today] });
  });

  it('treats null and blank fields as absent', () => {
    const r = validateCoachRequest({
      addressAs: 'Papa',
      summaries: [{ status: 'declined', mood: null, outing: ' ', people_met: null, concerns: [], summary: null }],
    });
    expect(r).toEqual({ ok: true, addressAs: 'Papa', summaries: [{ status: 'declined' }] });
  });

  it('accepts text at exactly the limits', () => {
    const r = validateCoachRequest({
      addressAs: 'x'.repeat(COACH_LIMITS.addressAs),
      summaries: Array.from({ length: COACH_LIMITS.summaries }, () => ({ status: 'answered', summary: 'x'.repeat(COACH_LIMITS.summary) })),
    });
    expect(r.ok).toBe(true);
  });

  it.each<[unknown, string]>([
    [null, 'not an object'],
    [[today], 'an array'],
    [{ summaries: [today] }, 'no name'],
    [{ addressAs: '   ', summaries: [today] }, 'blank name'],
    [{ addressAs: 'x'.repeat(COACH_LIMITS.addressAs + 1), summaries: [today] }, 'name too long'],
    [{ addressAs: 'Amma' }, 'no summaries field'],
    [{ addressAs: 'Amma', summaries: [] }, 'empty summaries'],
    [{ addressAs: 'Amma', summaries: Array.from({ length: COACH_LIMITS.summaries + 1 }, () => today) }, 'too many summaries'],
    [{ addressAs: 'Amma', summaries: ['answered'] }, 'summary not an object'],
    [{ addressAs: 'Amma', summaries: [{ ...today, status: 'busy' }] }, 'unknown status'],
    [{ addressAs: 'Amma', summaries: [{ mood: 'good' }] }, 'missing status'],
    [{ addressAs: 'Amma', summaries: [{ ...today, mood: 'great' }] }, 'unknown mood'],
    [{ addressAs: 'Amma', summaries: [{ ...today, summary: 'x'.repeat(COACH_LIMITS.summary + 1) }] }, 'summary too long'],
    [{ addressAs: 'Amma', summaries: [{ ...today, people_met: 'Sharma aunty' }] }, 'people_met not a list'],
    [{ addressAs: 'Amma', summaries: [{ ...today, concerns: [42] }] }, 'non-text concern'],
  ])('rejects %#: %s', (body: unknown) => {
    expect(validateCoachRequest(body).ok).toBe(false);
  });
});

describe('call-coach prompt', () => {
  const [system, user] = buildCoachMessages('Amma', [missed, today]);

  it('is one system and one user message', () => {
    expect([system.role, user.role]).toEqual(['system', 'user']);
  });

  it('passes the notes intact as data, separate from the instructions', () => {
    expect(JSON.parse(user.content)).toEqual({ addressAs: 'Amma', calls: [missed, today] });
    for (const s of ['mandir', 'Sharma aunty', 'knee pain', 'kheer']) {
      expect(user.content).toContain(s);
      expect(system.content).not.toContain(s);
    }
  });

  it('states the grounding, tone, medical and format rules', () => {
    expect(system.content).toMatch(/ONLY in the notes/);
    expect(system.content).toMatch(/never invent/i);
    expect(system.content).toMatch(/no medical advice/i);
    expect(system.content).toMatch(/never alarming/i);
    expect(system.content).toMatch(/2 or 3/);
    expect(system.content).toContain(`at most ${COACH_LIMITS.title} characters`);
    expect(system.content).toContain(`at most ${COACH_LIMITS.detail} characters`);
    expect(system.content).toMatch(/JSON only/);
    expect(system.content).toContain('{"hooks":[{"title":"...","detail":"..."}]}');
  });
});

describe('call-coach reply parsing', () => {
  const hook = (title: string, detail = 'She went with Sharma aunty this morning.') => ({ title, detail });

  it('accepts bare JSON', () => {
    const r = parseCoachHooks(JSON.stringify({ hooks: [hook('Ask Amma about the mandir visit')] }));
    expect(r).toEqual({ ok: true, hooks: [hook('Ask Amma about the mandir visit')] });
  });

  it('accepts fenced JSON with prose, trims text, and drops extra fields', () => {
    const raw = 'Here you go:\n```json\n{"hooks":[{"title":"  Ask about the kheer ","detail":" She made it today. ","emoji":"x"}]}\n```';
    expect(parseCoachHooks(raw)).toEqual({ ok: true, hooks: [{ title: 'Ask about the kheer', detail: 'She made it today.' }] });
  });

  it('keeps the first three when the model sends more', () => {
    const r = parseCoachHooks(JSON.stringify({ hooks: [hook('one'), hook('two'), hook('three'), hook('four')] }));
    expect(r.ok && r.hooks.map((h) => h.title)).toEqual(['one', 'two', 'three']);
  });

  it('accepts text at exactly the limits', () => {
    const r = parseCoachHooks(JSON.stringify({ hooks: [hook('t'.repeat(COACH_LIMITS.title), 'd'.repeat(COACH_LIMITS.detail))] }));
    expect(r.ok).toBe(true);
  });

  it.each<[string, string]>([
    [JSON.stringify({ hooks: [hook('t'.repeat(COACH_LIMITS.title + 1))] }), 'title too long'],
    [JSON.stringify({ hooks: [hook('ok', 'd'.repeat(COACH_LIMITS.detail + 1))] }), 'detail too long'],
    [JSON.stringify({ hooks: [hook('ok'), { title: 'no detail' }] }), 'missing detail'],
    [JSON.stringify({ hooks: [hook('  ')] }), 'blank title'],
    [JSON.stringify({ hooks: ['Ask about the mandir'] }), 'hook not an object'],
    [JSON.stringify({ hooks: [] }), 'no hooks'],
    [JSON.stringify({ ideas: [hook('ok')] }), 'wrong key'],
    ['', 'empty'],
    ['Sorry, I cannot help with that.', 'prose only'],
    ['{hooks: [title]}', 'broken JSON'],
    [JSON.stringify([hook('a'), hook('b')]), 'top-level array'],
  ])('rejects %#: %s', (raw: string) => {
    expect(parseCoachHooks(raw).ok).toBe(false);
  });
});

describe('call-coach fallback', () => {
  it('skips the model only when no call was answered', () => {
    expect(allUnanswered([missed, { status: 'declined' }])).toBe(true);
    expect(allUnanswered([missed, today])).toBe(false);
  });

  it('gives one gentle hook', () => {
    expect(fallbackHooks('Amma')).toEqual([
      { title: "Amma didn't take today's call.", detail: 'A short call from you tonight would mean a lot.' },
    ]);
  });
});

describe('fallbackHooks with a long form of address', () => {
  it('keeps the title within the limit', () => {
    const { fallbackHooks, COACH_LIMITS } = jest.requireActual('../../supabase/functions/_shared/coach');
    const [hook] = fallbackHooks('A'.repeat(40));
    expect(hook.title.length).toBeLessThanOrEqual(COACH_LIMITS.title);
  });
});
