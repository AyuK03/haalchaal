import { newRecord } from '../../call/record';
import { addMemories, addRecap, emptyBook, followUpId, MAX_MEMORIES, parseBook, pickMemories, resolveCited } from '../memories';

const save = (text: string, follow_up = false) => ({ tool: 'save_memory' as const, text, follow_up });

describe('memory between calls', () => {
  it('stores what Saathi chose to remember, without repeats', () => {
    let b = addMemories(emptyBook(), [save('ghutne me dard', true), { tool: 'request_callback' }], '2026-12-21');
    b = addMemories(b, [save('Ghutne me dard', true)], '2026-12-22');
    expect(b.memories).toEqual([{ id: 'm1', date: '2026-12-21', text: 'ghutne me dard', followUp: true, resolved: false }]);
  });

  it('puts open follow-ups first, then recaps, and says when', () => {
    let b = addMemories(emptyBook(), [save('likes old songs'), save('knee pain', true)], '2026-12-20');
    b = addRecap(b, { ...newRecord(0), turns: 3, mood: 'low', concerns: ['knee pain'] }, '2026-12-21');
    const picked = pickMemories(b, '2026-12-22');
    expect(picked.map((m) => m.id)).toEqual(['m2', 'c1', 'm1']);
    expect(picked[0]).toMatchObject({ followUp: true, date: '2 days ago' });
    expect(picked[1]).toMatchObject({ date: 'yesterday', text: expect.stringContaining('mood low') });
  });

  it('follows up the last worry even when nothing was saved', () => {
    const b = addRecap(emptyBook(), { ...newRecord(0), turns: 2, concerns: ['chakkar'] }, '2026-12-21');
    expect(followUpId(b, pickMemories(b, '2026-12-22'))).toBe('c1');
    expect(followUpId(emptyBook(), [])).toBeUndefined();
  });

  it('does not raise a follow-up again once asked about', () => {
    const b = resolveCited(addMemories(emptyBook(), [save('knee pain', true)], '2026-12-21'), ['m1']);
    expect(pickMemories(b, '2026-12-22').some((m) => m.followUp)).toBe(false);
  });

  it('keeps the book small, open follow-ups last to go', () => {
    let b = addMemories(emptyBook(), [save('important follow up', true)], '2026-12-01');
    for (let i = 0; i < MAX_MEMORIES + 5; i++) b = addMemories(b, [save(`note ${i}`)], '2026-12-02');
    expect(b.memories).toHaveLength(MAX_MEMORIES);
    expect(b.memories.some((m) => m.text === 'important follow up')).toBe(true);
    expect(pickMemories(b, '2026-12-22')).toHaveLength(8);
  });

  it('starts afresh from a corrupt store', () => {
    expect(parseBook('{not json')).toEqual(emptyBook());
    expect(parseBook(JSON.stringify({ next: 'x' }))).toEqual(emptyBook());
  });

  it('a call with no turns leaves no recap', () => {
    expect(addRecap(emptyBook(), newRecord(0), '2026-12-22').recaps).toEqual([]);
  });
});
