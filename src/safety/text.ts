// Text helpers shared by every safety check. Speech-to-text gives us Hindi in
// Devanagari, romanised Hinglish or English, with free spelling, so matching
// works on a normalised form.

const NUKTA = /\u093C/g; // ज़ -> ज, so "ज़हर" and "जहर" match
const CHANDRABINDU = /\u0901/g; // साँस -> सांस

const SPELLINGS: [RegExp, string][] = [
  [/\b(nahin|nahee|nhi|nhin|nai)\b/g, 'nahi'],
  [/\b(mein|mei|men)\b/g, 'me'],
  [/\bmai\b/g, 'main'], // Hinglish "mai" is almost always "I"
  [/\b(hoon|hun|hu)\b/g, 'hu'],
  [/\b(bhagvan|bhagwaan|bhagwan ji)\b/g, 'bhagwan'],
  [/\b(saans|sans|saas|swas)\b/g, 'saans'],
];

export function normalize(text: string): string {
  let t = text.normalize('NFC').toLowerCase().replace(NUKTA, '').replace(CHANDRABINDU, '\u0902');
  t = t.replace(/[’'`]/g, '');
  // Keep Latin letters, digits and the Devanagari block; everything else is a space.
  t = t.replace(/[^a-z0-9\u0900-\u097F]+/g, ' ').trim();
  for (const [re, to] of SPELLINGS) t = t.replace(re, to);
  return t;
}

const isLatin = (s: string) => /^[a-z0-9 ]+$/.test(s);

/** Whole-word match for Latin terms, substring match for Devanagari (JS \b is ASCII-only). */
export function containsTerm(normalizedText: string, term: string): boolean {
  const t = normalize(term);
  if (!t) return false;
  if (!isLatin(t)) return normalizedText.includes(t);
  return new RegExp(`(?:^|[^a-z0-9])${escape(t)}(?:[^a-z0-9]|$)`).test(normalizedText);
}

export function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const DEVANAGARI = /[\u0900-\u097F]/;

/**
 * Builds one matcher from regex alternatives written against normalised text
 * (lower case, single spaces, spellings as in SPELLINGS). Latin alternatives
 * are word-bounded; Devanagari ones get the same nukta/chandrabindu folding
 * as the input.
 */
export function phrases(...alternatives: string[]): RegExp {
  const parts = alternatives.map((a) =>
    DEVANAGARI.test(a)
      ? `(?:${a.replace(NUKTA, '').replace(CHANDRABINDU, '\u0902')})`
      : `(?:^|[^a-z0-9])(?:${a})(?=[^a-z0-9]|$)`,
  );
  return new RegExp(parts.join('|'));
}

const NEGATION = /(?:^|[^a-z])(?:mat|nahi|na|never|dont|do not|not)(?:[^a-z]|$)|मत|नहीं|ना /;

/** Splits into clauses so a negation in one clause doesn't excuse another. */
export function clauses(text: string): string[] {
  return text
    .split(/[.!?।|,;\n]+/)
    .map((c) => normalize(c))
    .filter(Boolean);
}

export function isNegated(normalizedClause: string): boolean {
  return NEGATION.test(` ${normalizedClause} `);
}
