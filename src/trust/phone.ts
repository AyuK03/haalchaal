import AsyncStorage from '@react-native-async-storage/async-storage';

import { Ring } from '../../modules/haalchaal-ring';
import { supabase } from '../backend/client';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../backend/config';
import { pairedElderId, resetThisPhone } from '../backend/pairing';
import { CONSENT_VERSION, type LocalConsent } from './consent';

// The parent's side of consent. Saying no or turning Saathi off works offline and
// at once (the daily calls stop on the phone); the database hears it when it can.
// Saying yes needs the database first, so the family never sees calls without it.

const CONSENT_KEY = 'haalchaal.consent';
const PAUSED_KEY = 'haalchaal.pausedCallTimes';

export async function readConsent(): Promise<LocalConsent | null> {
  try {
    return JSON.parse((await AsyncStorage.getItem(CONSENT_KEY)) ?? 'null') as LocalConsent | null;
  } catch {
    return null;
  }
}

const save = (c: LocalConsent) => AsyncStorage.setItem(CONSENT_KEY, JSON.stringify(c));

async function record(agreed: boolean): Promise<boolean> {
  const elder = await pairedElderId();
  if (!elder) return true; // not linked to a family: nothing to tell
  const { error } = await supabase.rpc('record_consent', { elder, agreed, consent_version: agreed ? CONSENT_VERSION : null });
  return !error;
}

/** Stops the daily calls, keeping their times so a later yes brings them back. Medicine reminders are untouched. */
export async function holdRings() {
  if (!Ring) return;
  const times = Ring.getDailyTimes();
  if (times.length) await AsyncStorage.setItem(PAUSED_KEY, JSON.stringify(times));
  Ring.setDailyTimes([]);
}

/** Brings back the held call times; false when there were none (the times still need choosing). */
export async function resumeRings(): Promise<boolean> {
  if (!Ring) return false;
  const paused = JSON.parse((await AsyncStorage.getItem(PAUSED_KEY)) ?? '[]') as string[];
  await AsyncStorage.removeItem(PAUSED_KEY);
  if (paused.length) Ring.setDailyTimes(paused);
  return paused.length > 0 || Ring.getDailyTimes().length > 0;
}

/** The parent said yes. "offline" when the database could not record it (nothing changes then). */
export async function giveConsent(): Promise<{ ok: true; hasTimes: boolean } | { ok: false }> {
  if (!(await record(true))) return { ok: false };
  await save({ state: 'given', at: new Date().toISOString(), version: CONSENT_VERSION, synced: true });
  return { ok: true, hasTimes: await resumeRings() };
}

/** The parent said no, or turned Saathi off: the calls stop now, online or not. */
export async function stopSaathi() {
  const before = await readConsent();
  const state = before?.state === 'given' ? 'withdrawn' : 'declined';
  await save({ state, at: new Date().toISOString(), version: null, synced: false });
  await holdRings();
  if (await record(false)) await save({ state, at: new Date().toISOString(), version: null, synced: true });
}

/** Sends a "no" that was given offline. Never throws. */
export async function syncConsent() {
  const c = await readConsent().catch(() => null);
  if (!c || c.synced || c.state === 'given') return;
  if (await record(false).catch(() => false)) await save({ ...c, synced: true });
}

/**
 * "इस फ़ोन से सब मिटाएँ": unlinks this phone and forgets everything on it: calls,
 * medicine reminders, saved summaries not yet sent, the sign-in. The parent's
 * data the family already has stays with the family (they can delete it there).
 */
export async function wipeThisPhone() {
  Ring?.setDailyTimes([]);
  Ring?.setMedicineReminders({});
  Ring?.clearLog();
  const session = (await supabase.auth.getSession()).data.session;
  if (session) {
    // Deleting the phone's anonymous account also removes its link to the parent.
    const res = await fetch(`${SUPABASE_URL}/functions/v1/delete-account`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ scope: 'account' }),
    }).catch(() => null);
    if (!res?.ok) await supabase.from('devices').delete().eq('user_id', session.user.id).then(() => null, () => null);
  }
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('haalchaal.'));
  if (keys.length) await AsyncStorage.multiRemove(keys);
  await resetThisPhone();
}
