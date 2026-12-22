import { CATEGORIES, categoryFor, namedItems } from '../fluency';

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
