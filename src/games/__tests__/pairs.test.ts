import { closeOpen, deal, flip, nextPairs, type PairCard } from '../pairs';

const seq = (xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length];
};

describe('जोड़ी मिलाओ', () => {
  it('deals each picture twice', () => {
    const cards = deal(3, seq([0.3, 0.9, 0.1, 0.5, 0.7]));
    expect(cards).toHaveLength(6);
    const counts = new Map<string, number>();
    cards.forEach((c) => counts.set(c.face.emoji, (counts.get(c.face.emoji) ?? 0) + 1));
    expect([...counts.values()]).toEqual([2, 2, 2]);
  });

  it('keeps a match, turns a mismatch back, and ends when all are found', () => {
    let cards: PairCard[] = deal(2, seq([0.2, 0.6, 0.4, 0.8]));
    const a = cards[0].face.emoji;
    const same = cards.findIndex((c, i) => i > 0 && c.face.emoji === a);
    const diff = cards.findIndex((c) => c.face.emoji !== a);

    let r = flip(cards, 0);
    expect(r.event).toBe('open');
    r = flip(r.cards, diff);
    expect(r.event).toBe('miss');
    expect(flip(r.cards, same).event).toBe('ignored'); // a third card waits for the two to turn back
    cards = closeOpen(r.cards);
    expect(cards.every((c) => !c.open)).toBe(true);

    r = flip(cards, 0);
    r = flip(r.cards, same);
    expect(r.event).toBe('match');
    expect(flip(r.cards, 0).event).toBe('ignored'); // a found pair stays found
    const rest = r.cards.map((c, i) => (c.matched ? -1 : i)).filter((i) => i >= 0);
    r = flip(r.cards, rest[0]);
    r = flip(r.cards, rest[1]);
    expect(r.event).toBe('won');
  });

  it('gets one pair harder each round, up to six', () => {
    expect([3, 4, 5, 6].map(nextPairs)).toEqual([4, 5, 6, 6]);
  });
});
