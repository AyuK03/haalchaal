import { WORDS } from '../words';
import { declines, newPlan, pickWords, planTurn, recallScore, recalledWords, reminiscenceTopic, settle, wordsUsed, type CallPlan } from '../plan';

const word = (hi: string) => WORDS.find((w) => w.hi === hi)!;
const words = [word('आम'), word('घड़ी'), WORDS.find((w) => w.group !== 'fruit' && w.group !== 'home')!];

/** Plays turns with the model always answering; returns the plans and the final plan. */
function play(p: CallPlan, turns: { text: string; minutesLeft?: number; calm?: boolean }[]) {
  const out = [];
  for (const t of turns) {
    const tp = planTurn(p, { text: t.text, minutesLeft: t.minutesLeft ?? 4, calm: t.calm ?? true });
    out.push(tp);
    p = settle(p, tp, 'model');
  }
  return { plans: out, plan: p };
}

describe('pickWords', () => {
  it('picks three words from three different groups', () => {
    const picked = pickWords([], '2026-12-22', () => 0.5);
    expect(picked).toHaveLength(3);
    expect(new Set(picked.map((w) => w.group)).size).toBe(3);
  });

  it('avoids words used in the last two weeks', () => {
    const recent = WORDS.slice(0, 6).map((w) => ({ hi: w.hi, date: '2026-12-15' }));
    let seed = 0;
    const picked = pickWords(recent, '2026-12-22', () => (seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (const w of picked) expect(recent.map((r) => r.hi)).not.toContain(w.hi);
  });
});

describe('recalledWords', () => {
  it('hears Devanagari, Roman and English answers, with or without nukta', () => {
    expect(recalledWords('aam aur ghadi', words)).toEqual(['आम', 'घड़ी']);
    expect(recalledWords('घडी, mango', words)).toEqual(['आम', 'घड़ी']);
    expect(recalledWords('pata nahi', words)).toEqual([]);
  });

  it('does not count a word hidden inside another', () => {
    expect(recalledWords('aamir aaya tha', words)).toEqual([]);
  });

  it('knows when they would rather not play', () => {
    expect(declines('nahi khelna abhi')).toBe(true);
    expect(declines('rehne do beta')).toBe(true);
    expect(declines('aam tha shayad')).toBe(false);
  });
});

describe('the word game', () => {
  const start = () => newPlan({ addressAs: 'Amma', words });

  it('introduces the words on the second turn and asks for them later', () => {
    const { plans } = play(start(), [{ text: 'theek hu' }, { text: 'chai pee' }, { text: 'haan' }, { text: 'mandir gayi' }, { text: 'achha' }, { text: 'haan' }]);
    expect(plans[0].append).toBeUndefined();
    expect(plans[1].append).toContain('आम');
    expect(plans[1].plan.join(' ')).toMatch(/ask NO question/);
    expect(plans[2].plan.join(' ')).toMatch(/never repeat or mention its three words/);
    expect(plans.slice(3).some((p) => p.append?.includes('तीन शब्द बताइए'))).toBe(true);
  });

  it('scores 3 when all words come back, gently', () => {
    const { plans, plan } = play(start(), [{ text: 'a' }, { text: 'b' }, { text: 'c' }, { text: 'd', minutesLeft: 2 }, { text: `aam, ghadi, ${words[2].variants[0]}` }]);
    expect(plans[4].gentle).toBe(true);
    expect(plans[4].plan.join(' ')).toMatch(/Never say wrong/);
    expect(recallScore(plan)).toBe(3);
  });

  it('gives one hint, then ends with the score, whatever they say', () => {
    const { plans, plan } = play(start(), [{ text: 'a' }, { text: 'b' }, { text: 'c' }, { text: 'd', minutesLeft: 2 }, { text: 'aam tha' }, { text: 'yaad nahi' }]);
    expect(plans[4].append).toContain('इशारा');
    expect(plans[5].append).toBeUndefined();
    expect(recallScore(plan)).toBe(1);
  });

  it('respects "rehne do": no score, no pressure', () => {
    const { plans, plan } = play(start(), [{ text: 'a' }, { text: 'b' }, { text: 'c' }, { text: 'd', minutesLeft: 2 }, { text: 'rehne do, nahi khelna' }]);
    expect(plans[4].plan.join(' ')).toMatch(/perfectly fine/);
    expect(recallScore(plan)).toBeNull();
  });

  it('never starts when they sound low, and is not played that call', () => {
    const { plans, plan } = play(start(), [{ text: 'a', calm: false }, { text: 'b', calm: false }, { text: 'c', calm: false }, { text: 'd', calm: false }, { text: 'e' }]);
    expect(plans.every((p) => !p.append)).toBe(true);
    expect(recallScore(plan)).toBeNull();
    expect(wordsUsed(plan)).toEqual([]);
  });

  it('stops without a score when a safety script answers', () => {
    const p = start();
    const t1 = planTurn(p, { text: 'a', minutesLeft: 4, calm: true });
    const p1 = settle(p, t1, 'model');
    const t2 = planTurn(p1, { text: 'b', minutesLeft: 4, calm: true });
    const p2 = settle(p1, t2, 'template');
    expect(p2.game?.step).toBe('stopped');
    expect(recallScore(p2)).toBeNull();
  });

  it('a fallback line keeps the step to try again', () => {
    const p = start();
    const t1 = planTurn(p, { text: 'a', minutesLeft: 4, calm: true });
    expect(settle(p, t1, 'fallback').game?.step).toBe('ready');
  });

  it('is off when the family turned it off', () => {
    const { plans } = play(newPlan({ addressAs: 'Amma', words: null }), [{ text: 'a' }, { text: 'b' }, { text: 'c' }]);
    expect(plans.every((p) => !p.append)).toBe(true);
  });
});

describe('follow-up and reminiscence', () => {
  it('follows up first, citing the memory', () => {
    const t = planTurn(newPlan({ addressAs: 'Amma', followUp: 'm3', words: null }), { text: 'namaste', minutesLeft: 5, calm: true });
    expect(t.plan.join(' ')).toContain('"m3" in cited_memory_ids');
  });

  it('asks about the past once, from the profile', () => {
    const topic = reminiscenceTopic({ hometown: 'Almora', interests: [], people: [] }, 0);
    expect(topic).toContain('Almora');
    const { plans } = play(newPlan({ addressAs: 'Amma', reminiscence: topic, words: null }), [{ text: 'a' }, { text: 'b' }, { text: 'c' }, { text: 'd' }]);
    expect(plans.filter((p) => p.plan.join(' ').includes('happy memory')).length).toBe(1);
  });

  it('has nothing to reminisce about with an empty profile', () => {
    expect(reminiscenceTopic({ interests: [], people: [] }, 3)).toBeUndefined();
  });
});

