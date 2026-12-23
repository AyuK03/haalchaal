// "जोड़ी मिलाओ": turn two cards, keep them if they match. Gentle by design: no timer,
// no score shown, never "wrong"; a mismatch simply turns back over. Pure, so tested.

export type Face = { emoji: string; hi: string };
export type PairCard = { id: number; face: Face; open: boolean; matched: boolean };
export type FlipEvent = 'open' | 'match' | 'miss' | 'won' | 'ignored';

// Pictures every phone shows (emoji from 2016 or earlier), named as an elder would.
export const FACES: Face[] = [
  { emoji: '🌸', hi: 'फूल' },
  { emoji: '🐘', hi: 'हाथी' },
  { emoji: '🌙', hi: 'चाँद' },
  { emoji: '☀️', hi: 'सूरज' },
  { emoji: '🏠', hi: 'घर' },
  { emoji: '🐄', hi: 'गाय' },
  { emoji: '🌳', hi: 'पेड़' },
  { emoji: '☕', hi: 'चाय' },
  { emoji: '🍎', hi: 'सेब' },
  { emoji: '🐟', hi: 'मछली' },
  { emoji: '🌹', hi: 'गुलाब' },
  { emoji: '🐦', hi: 'चिड़िया' },
];

export const FIRST_PAIRS = 3;
export const MAX_PAIRS = 6;
export const nextPairs = (pairs: number) => Math.min(pairs + 1, MAX_PAIRS);

const shuffle = <T,>(xs: T[], rand: () => number) =>
  xs
    .map((x) => ({ x, k: rand() }))
    .sort((a, b) => a.k - b.k)
    .map((p) => p.x);

/** `pairs` different pictures, each twice, shuffled. */
export function deal(pairs: number, rand: () => number = Math.random): PairCard[] {
  const faces = shuffle(FACES, rand).slice(0, Math.max(1, Math.min(pairs, FACES.length)));
  return shuffle([...faces, ...faces], rand).map((face, id) => ({ id, face, open: false, matched: false }));
}

/** Turns card `i`. Two open cards that differ stay open until `closeOpen`; a third turn waits for that. */
export function flip(cards: PairCard[], i: number): { cards: PairCard[]; event: FlipEvent } {
  const card = cards[i];
  const waiting = cards.filter((c) => c.open && !c.matched);
  if (!card || card.open || card.matched || waiting.length >= 2) return { cards, event: 'ignored' };
  const opened = cards.map((c, j) => (j === i ? { ...c, open: true } : c));
  if (!waiting.length) return { cards: opened, event: 'open' };
  const other = waiting[0];
  if (other.face.emoji !== card.face.emoji) return { cards: opened, event: 'miss' };
  const matched = opened.map((c) => (c.id === other.id || c.id === card.id ? { ...c, matched: true } : c));
  return { cards: matched, event: matched.every((c) => c.matched) ? 'won' : 'match' };
}

/** After a mismatch: the two cards turn back over. */
export const closeOpen = (cards: PairCard[]) => cards.map((c) => (c.matched ? c : { ...c, open: false }));
