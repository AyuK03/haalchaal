import { z } from 'zod';

import type { Memory } from '../agent/prompt';
import type { ToolCall } from '../agent/schema';
import type { CallRecord } from '../call/record';

// Memory between calls, kept only on the parent's phone: what Saathi chose to
// remember (save_memory), a short recap of the last few calls, and the game words
// used lately. Each call gets a few of these as its MEMORIES; anything Saathi says
// about an earlier call must cite one of their ids (the output check enforces it).
// Pure, so the choices are tested; src/memory/store.ts keeps the book on the phone.

const memorySchema = z.object({
  id: z.string(),
  date: z.string(),
  text: z.string(),
  followUp: z.boolean(),
  resolved: z.boolean(),
});
const recapSchema = z.object({
  date: z.string(),
  mood: z.enum(['good', 'okay', 'low']).optional(),
  sleep: z.enum(['good', 'okay', 'poor']).optional(),
  outing: z.string().optional(),
  concerns: z.array(z.string()),
});
export const bookSchema = z.object({
  next: z.number().int().nonnegative(),
  memories: z.array(memorySchema),
  recaps: z.array(recapSchema),
  words: z.array(z.object({ hi: z.string(), date: z.string() })),
});

export type StoredMemory = z.infer<typeof memorySchema>;
export type CallRecap = z.infer<typeof recapSchema>;
export type MemoryBook = z.infer<typeof bookSchema>;

export const emptyBook = (): MemoryBook => ({ next: 1, memories: [], recaps: [], words: [] });

export const MAX_MEMORIES = 40;
const MAX_RECAPS = 3;
const MAX_WORDS = 60; // about three weeks of games
export const MAX_PER_CALL = 8;

/** A stored book that fails its check (an old shape, a corrupt write) starts afresh. */
export function parseBook(raw: string | null): MemoryBook {
  try {
    const parsed = bookSchema.safeParse(JSON.parse(raw ?? 'null'));
    return parsed.success ? parsed.data : emptyBook();
  } catch {
    return emptyBook();
  }
}

/** Keeps the newest; open follow-ups outlast everything else. */
function cap(memories: StoredMemory[]): StoredMemory[] {
  if (memories.length <= MAX_MEMORIES) return memories;
  const open = (m: StoredMemory) => m.followUp && !m.resolved;
  const drop = new Set(
    [...memories.filter((m) => !open(m)), ...memories.filter(open)].slice(0, memories.length - MAX_MEMORIES).map((m) => m.id),
  );
  return memories.filter((m) => !drop.has(m.id));
}

/** Stores what the model asked to remember this turn (repeats are skipped). */
export function addMemories(b: MemoryBook, tools: ToolCall[], date: string): MemoryBook {
  let next = b.next;
  const memories = [...b.memories];
  for (const t of tools) {
    if (t.tool !== 'save_memory') continue;
    const text = t.text.replace(/\s+/g, ' ').trim();
    if (!text || memories.some((m) => !m.resolved && m.text.toLowerCase() === text.toLowerCase())) continue;
    memories.push({ id: `m${next++}`, date, text, followUp: t.follow_up, resolved: false });
  }
  return { ...b, next, memories: cap(memories) };
}

/** A follow-up Saathi has asked about is done: it is not raised again. */
export function resolveCited(b: MemoryBook, ids: string[]): MemoryBook {
  if (!ids.length) return b;
  return { ...b, memories: b.memories.map((m) => (m.followUp && ids.includes(m.id) ? { ...m, resolved: true } : m)) };
}

/** A finished call's recap (only what was logged); the last three are kept. */
export function addRecap(b: MemoryBook, rec: CallRecord, date: string): MemoryBook {
  if (rec.turns === 0) return b;
  const recap: CallRecap = { date, mood: rec.mood, sleep: rec.sleep, outing: rec.outing, concerns: rec.concerns.slice(0, 4) };
  return { ...b, recaps: [...b.recaps, recap].slice(-MAX_RECAPS) };
}

export function addWords(b: MemoryBook, words: string[], date: string): MemoryBook {
  if (!words.length) return b;
  return { ...b, words: [...b.words, ...words.map((hi) => ({ hi, date }))].slice(-MAX_WORDS) };
}

export function recapText(r: CallRecap): string {
  const parts = [
    r.mood && `mood ${r.mood}`,
    r.sleep && `slept ${r.sleep === 'poor' ? 'poorly' : r.sleep === 'good' ? 'well' : 'okay'}`,
    r.outing && `went out: ${r.outing}`,
    r.concerns.length ? `mentioned: ${r.concerns.join('; ')}` : '',
  ].filter(Boolean);
  return `Call recap: ${parts.length ? parts.join('; ') : 'a short chat, nothing in particular'}`;
}

/**
 * This call's MEMORIES, at most 8: open follow-ups first (newest first), then the
 * recaps of the last calls (newest first), then other recent memories.
 */
export function pickMemories(b: MemoryBook, today: string, max = MAX_PER_CALL): Memory[] {
  const when = (date: string) => {
    const days = Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000);
    return days <= 0 ? 'earlier today' : days === 1 ? 'yesterday' : `${days} days ago`;
  };
  const newestFirst = <T,>(xs: T[]) => [...xs].reverse();
  const open = newestFirst(b.memories.filter((m) => m.followUp && !m.resolved));
  const recaps = newestFirst(b.recaps).map((r, i): Memory => ({ id: `c${i + 1}`, date: when(r.date), text: recapText(r) }));
  const others = newestFirst(b.memories.filter((m) => !m.followUp));
  return [
    ...open.map((m): Memory => ({ id: m.id, date: when(m.date), text: m.text, followUp: true })),
    ...recaps,
    ...others.map((m): Memory => ({ id: m.id, date: when(m.date), text: m.text })),
  ].slice(0, max);
}

/**
 * What Saathi follows up on first: the newest open follow-up, else the last call's
 * worries (recap "c1"), so "कल घुटने में दर्द था" is asked about even if nothing was saved.
 */
export function followUpId(b: MemoryBook, picked: Memory[]): string | undefined {
  const open = picked.find((m) => m.followUp);
  if (open) return open.id;
  const last = b.recaps.at(-1);
  return last?.concerns.length && picked.some((m) => m.id === 'c1') ? 'c1' : undefined;
}
