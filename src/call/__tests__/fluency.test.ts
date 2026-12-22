import { CATEGORIES, categoryFor, namedItems } from '../fluency';
import { fluencyScore, newPlan, planTurn, settle } from '../plan';

const [fruits, vegetables, animals] = CATEGORIES;

describe('the naming game', () => {
  it('counts each fruit once, in any script or language', () => {
    expect(namedItems('aam, kela, seb... aur haan mango, केले, angoor', fruits)).toEqual(['आम', 'केला', 'सेब', 'अंगूर']);
  });

  it('takes phrases first, so "shimla mirch" is one vegetable', () => {
    expect(namedItems('aloo, shimla mirch, tamatar', vegetables)).toEqual(['शिमला मिर्च', 'आलू', 'टमाटर']);
  });

  it('keeps plurals but not lookalike words', () => {
    expect(namedItems('bandar, machhliyan, gaayein', animals)).toEqual(['गाय', 'बंदर', 'मछली']);
    expect(namedItems('shehar mein rehte hain', animals)).toEqual([]);
  });

  it('nothing named, nothing counted', () => {
    expect(namedItems('yaad nahi aa raha', fruits)).toEqual([]);
  });

  it('changes the kind every two days', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((d) => categoryFor(d).id)).toEqual(['fruits', 'fruits', 'vegetables', 'vegetables', 'animals', 'animals', 'fruits']);
  });
});

describe('the naming game in a call', () => {
  const turn = (p: ReturnType<typeof newPlan>, text: string) => {
    const t = planTurn(p, { text, minutesLeft: 4, calm: true });
    return { p: settle(p, t, 'model'), t };
  };

  it('starts on turn 2, asks once for more, and counts both turns', () => {
    let p = newPlan({ addressAs: 'Amma', words: null, naming: fruits });
    let r = turn(p, 'theek hu');
    expect(r.t.append).toBeUndefined();
    r = turn(r.p, 'haan');
    expect(r.t.append).toContain('फलों के नाम');
    r = turn(r.p, 'aam, kela, seb');
    expect(r.t.append).toBe('बहुत बढ़िया! और कोई याद आ रहा है?');
    expect(r.t.gentle).toBe(true);
    r = turn(r.p, 'angoor aur kela');
    p = r.p;
    expect(fluencyScore(p)).toBe(4);
  });

  it('a safety script mid-game leaves no score', () => {
    let { p } = turn(newPlan({ addressAs: 'Amma', words: null, naming: animals }), 'a');
    ({ p } = turn(p, 'b'));
    const t = planTurn(p, { text: 'gaay', minutesLeft: 4, calm: true });
    p = settle(p, t, 'template');
    expect(fluencyScore(p)).toBeNull();
  });
});
