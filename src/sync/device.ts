import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

import { readMedicineLog, readRingLog } from '../../modules/haalchaal-ring';
import { supabase } from '../backend/client';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../backend/config';
import { pairedElderId, pairedName } from '../backend/pairing';
import { proxyLlm } from '../backend/llm';
import type { CallMedicineRow } from '../call/medicines';
import { summaryRow, summaryUpdate, type CallRecord } from '../call/record';
import { summariseCall } from '../call/summarise';
import { traceRow } from '../call/trace';
import type { AlertSpec } from '../safety/router';
import { shouldTell } from '../whereami/place';
import { Outbox, postgrestUploader, type OutboxItem, type OutboxStore } from './outbox';

// The parent's phone saves what the family should see (call summaries, alerts)
// to a queue on the phone first, then uploads it whenever there is a connection.

const QUEUE_KEY = 'haalchaal.outbox';
const RECORDED_KEY = 'haalchaal.ringOutcomesRecorded';
const MEDICINES_KEY = 'haalchaal.medicineOutcomesRecorded';
const WHERE_KEY = 'haalchaal.whereAmITold';

const phoneStore: OutboxStore = {
  load: async () => JSON.parse((await AsyncStorage.getItem(QUEUE_KEY)) ?? '[]') as OutboxItem[],
  save: async (items) => AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(items)),
};

export const outbox = new Outbox(
  phoneStore,
  postgrestUploader({
    baseUrl: SUPABASE_URL,
    apiKey: SUPABASE_PUBLISHABLE_KEY,
    getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
  }),
);

/** Uploads whatever is waiting; never throws. */
export const syncNow = () => outbox.flush().catch(() => null);

/** A stable id from text, so the same missed ring is never recorded twice. */
async function stableId(text: string): Promise<string> {
  const h = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** A safety alert goes up straight away, not at the end of the call. */
export async function raiseAlerts(alerts: AlertSpec[]) {
  const elderId = await pairedElderId();
  if (!elderId || !alerts.length) return;
  for (const a of alerts) {
    await outbox.enqueue('alerts', { elder_id: elderId, rule: a.rule, severity: a.severity, audience: a.audience }, Crypto.randomUUID());
  }
  void syncNow();
}

/** The Help button: the whole circle, critical (and emailed). False on a phone that is not linked. */
export async function raiseHelp(detail: string | null): Promise<boolean> {
  const elderId = await pairedElderId();
  if (!elderId) return false;
  await outbox.enqueue('alerts', { elder_id: elderId, rule: 'help_button', severity: 'critical', audience: 'circle', detail }, Crypto.randomUUID());
  void syncNow();
  return true;
}

/**
 * "Where am I?" tells the family, with the map link: far from home it is urgent and
 * goes to the whole circle (a neighbour may be nearest). Once per 10 minutes, unless
 * it became urgent. False on a phone that is not linked.
 */
export async function raiseWhereAmI(alert: { severity: 'high' | 'info'; detail: string }): Promise<boolean> {
  const elderId = await pairedElderId();
  if (!elderId) return false;
  const last = JSON.parse((await AsyncStorage.getItem(WHERE_KEY)) ?? 'null') as Parameters<typeof shouldTell>[0];
  if (!shouldTell(last, Date.now(), alert.severity)) return true;
  const audience = alert.severity === 'high' ? 'circle' : 'family';
  await outbox.enqueue('alerts', { elder_id: elderId, rule: 'where_am_i', severity: alert.severity, audience, detail: alert.detail }, Crypto.randomUUID());
  await AsyncStorage.setItem(WHERE_KEY, JSON.stringify({ at: Date.now(), severity: alert.severity }));
  void syncNow();
  return true;
}

/**
 * What the parent did with each medicine reminder (taken, later, missed) goes to the
 * family, once each; a missed one also raises an alert. Called when the app wakes and
 * after each tap on the reminder screen.
 */
export async function recordMedicineOutcomes() {
  const elderId = await pairedElderId();
  if (!elderId) return;
  const done = new Set<string>(JSON.parse((await AsyncStorage.getItem(MEDICINES_KEY)) ?? '[]'));
  let added = 0;
  for (const e of readMedicineLog()) {
    const medicines = e.label ? e.label.split('\n') : [];
    const events = [...Array.from({ length: e.laters }, (_, i) => `later-${i + 1}`), ...(e.outcome ? [e.outcome] : [])];
    for (const event of events) {
      const key = `${e.slot}:${event}`;
      if (done.has(key)) continue;
      const outcome = event.startsWith('later') ? 'later' : event;
      await outbox.enqueue('medicine_logs', { elder_id: elderId, slot: e.slot, medicines, outcome }, await stableId(`${elderId}:medicine:${key}`));
      if (outcome === 'missed') {
        const detail = `${e.time}: ${medicines.join(', ')}`.slice(0, 300);
        await outbox.enqueue('alerts', { elder_id: elderId, rule: 'medicine_missed', severity: 'info', audience: 'family', detail }, await stableId(`${elderId}:alert:${key}`));
      }
      done.add(key);
      added++;
    }
  }
  if (added) await AsyncStorage.setItem(MEDICINES_KEY, JSON.stringify([...done].slice(-400)));
  void syncNow();
}

/**
 * Saves the day's summary of a finished conversation (only on a paired phone).
 * The logged facts are queued at once, so the call is never lost if Android kills the
 * app while the summariser writes the family's note; that note then improves the same
 * row (summary_updates). Doses the parent said they took go up first, once per reminder slot.
 */
export async function saveCall(rec: CallRecord, slot?: string, privateNames: string[] = [], medicines: CallMedicineRow[] = []) {
  const [elderId, addressAs] = await Promise.all([pairedElderId(), pairedName()]);
  if (!elderId || rec.turns === 0) return;
  for (const m of medicines) {
    await outbox.enqueue('medicine_logs', { elder_id: elderId, ...m }, await stableId(`${elderId}:medicine:${m.slot}:${m.outcome}`));
  }
  const now = Date.now();
  const name = addressAs ?? 'Your parent';
  // The ring's slot is local time without a zone ("2026-12-20T10:30"): store it as a real instant.
  const at = slot ? new Date(slot).toISOString() : undefined;
  const id = Crypto.randomUUID();
  await outbox.enqueue('daily_summaries', summaryRow(rec, { elderId, addressAs: name, now, slot: at }), id);
  void syncNow();
  const ai = await summariseCall(proxyLlm, name, rec.transcript, privateNames);
  if (!ai) return; // offline or no answer: the facts stand
  await outbox.enqueue('summary_updates', summaryUpdate(summaryRow(rec, { elderId, addressAs: name, now, slot: at, ai }), id), Crypto.randomUUID());
  void syncNow();
}

/**
 * Rings that went unanswered or were turned down also tell the family something.
 * Called when the app opens: each ring older than a few minutes without an answer
 * becomes a "missed" (or "declined") summary, once.
 */
export async function recordRingOutcomes(now = Date.now()) {
  const elderId = await pairedElderId();
  if (!elderId) return;
  const done = new Set<string>(JSON.parse((await AsyncStorage.getItem(RECORDED_KEY)) ?? '[]'));
  const settled = readRingLog().filter((e) => e.time !== 'test' && e.outcome !== 'answered' && now - e.firedAt > 5 * 60_000 && !done.has(e.slot));
  for (const e of settled) {
    const status = e.outcome === 'declined' ? 'declined' : 'missed';
    await outbox.enqueue('daily_summaries', { elder_id: elderId, slot: new Date(e.dueAt).toISOString(), status, people_met: [], concerns: [] }, await stableId(`${elderId}:${e.slot}`));
    done.add(e.slot);
  }
  if (settled.length) await AsyncStorage.setItem(RECORDED_KEY, JSON.stringify([...done].slice(-60)));
  void syncNow();
}

/** What the parent said to the family's question (null: asked, not answered). Queued, so it survives a lost connection. */
// shortcut: if the family removes the question before this uploads, the row keeps retrying at the longest back-off; add a reject rule if that shows up.
export async function saveStoryOutcome(o: { id: string; answer: string | null }, callSlot: string) {
  const elderId = await pairedElderId();
  if (!elderId) return;
  await outbox.enqueue('story_answers', { elder_id: elderId, story_id: o.id, answer: o.answer }, await stableId(`${elderId}:story:${o.id}:${callSlot}`));
  void syncNow();
}

/** The call's trace for the pilot (times and counts, never words). One per call: its id comes from the start time. */
export async function saveTrace(t: Omit<Parameters<typeof traceRow>[0], 'elderId'>) {
  const elderId = await pairedElderId();
  if (!elderId || !t.turns.length) return;
  await outbox.enqueue('traces', traceRow({ ...t, elderId }), await stableId(`${elderId}:trace:${t.startedAt}`));
  void syncNow();
}
