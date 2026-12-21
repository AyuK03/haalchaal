import AsyncStorage from '@react-native-async-storage/async-storage';

import type { TurnResult } from '../agent/turn';
import type { CallRecord } from '../call/record';
import { addMemories, addRecap, addWords, parseBook, resolveCited, type MemoryBook } from './memories';

// The memory book on the parent's phone. It never leaves the phone except as a
// few redacted lines inside the call's prompt. Changes run one at a time, so two
// quick turns never overwrite each other.

export const MEMORY_KEY = 'haalchaal.memory';

export const loadBook = async (): Promise<MemoryBook> => parseBook(await AsyncStorage.getItem(MEMORY_KEY).catch(() => null));

let tail: Promise<unknown> = Promise.resolve();
function change(fn: (b: MemoryBook) => MemoryBook): Promise<void> {
  const run = tail.then(async () => AsyncStorage.setItem(MEMORY_KEY, JSON.stringify(fn(await loadBook()))));
  tail = run.catch(() => undefined);
  return run.catch(() => undefined); // memory is a nicety: a failed write never breaks the call
}

/** After each turn: what Saathi chose to remember, and the follow-ups she asked about. */
export const rememberTurn = (r: TurnResult, today: string) => change((b) => resolveCited(addMemories(b, r.tools, today), r.cited ?? []));

/** After the call: its recap, and the game words used today. */
export const rememberCall = (rec: CallRecord, words: string[], today: string) => change((b) => addWords(addRecap(b, rec, today), words, today));
