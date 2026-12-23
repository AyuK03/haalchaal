import AsyncStorage from '@react-native-async-storage/async-storage';

import { newRecord, type CallRecord } from '../../call/record';
import { saveCall } from '../device';
import type { OutboxItem } from '../outbox';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
    clear: async () => store.clear(),
  };
});
let mockN = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `id-${++mockN}`,
  digestStringAsync: async (_: string, text: string) => jest.requireActual<typeof import('crypto')>('crypto').createHash('sha256').update(text).digest('hex'),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
}));
// Offline: no session, so every upload waits in the queue where the test can read it.
jest.mock('../../backend/client', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }));
jest.mock('../../backend/pairing', () => ({ pairedElderId: async () => 'elder-1', pairedName: async () => 'Amma' }));
jest.mock('../../../modules/haalchaal-ring', () => ({ Ring: null, readRingLog: () => [], readMedicineLog: () => [] }));
let mockAnswer: (text: string) => void = () => {};
jest.mock('../../backend/llm', () => ({ proxyLlm: () => new Promise<string>((resolve) => (mockAnswer = resolve)) }));

const queued = async () => JSON.parse((await AsyncStorage.getItem('haalchaal.outbox')) ?? '[]') as OutboxItem[];
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};

const call: CallRecord = {
  ...newRecord(Date.now() - 60_000), // a one-minute call
  turns: 3,
  mood: 'good',
  transcript: [
    { who: 'parent', text: 'aaj mandir gayi thi' },
    { who: 'saathi', text: 'वाह अम्मा!' },
  ],
};

describe('saving a call', () => {
  beforeEach(() => AsyncStorage.clear());

  it("queues the facts at once, before the summariser answers, then improves the same row", async () => {
    const saving = saveCall(call, '2026-12-21T10:00');
    await settle();
    const [facts] = await queued();
    expect(facts).toMatchObject({ table: 'daily_summaries', payload: { elder_id: 'elder-1', status: 'answered', mood: 'good' } });
    expect(String(facts.payload.summary)).toMatch(/^Amma talked with Saathi/); // safe even if Android kills the app now

    mockAnswer(JSON.stringify({ summary: 'They went to the temple.', mood: 'good', outing: 'temple', people_met: [], concerns: [] }));
    await saving;
    const [, update] = await queued();
    expect(update).toMatchObject({ table: 'summary_updates', payload: { summary_id: facts.id, elder_id: 'elder-1', outing: 'temple' } });
    expect(update.payload.summary).toBe('Amma talked with Saathi for 1 min. They went to the temple.');
  });

  it('keeps only the facts when the summariser has no answer', async () => {
    const saving = saveCall(call);
    await settle();
    mockAnswer('not json');
    await saving;
    expect((await queued()).map((i) => i.table)).toEqual(['daily_summaries']);
  });
});
