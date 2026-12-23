import AsyncStorage from '@react-native-async-storage/async-storage';

import { Ring } from '../../modules/haalchaal-ring';
import { supabase } from '../backend/client';
import { pairedElderId, setPairedName } from '../backend/pairing';
import { pairedCareProfile } from '../backend/profile';
import { cleanTimes } from '../ring/schedule';
import { needsConsent } from '../trust/consent';
import { readConsent } from '../trust/phone';
import { reminders, sameReminders } from './plan';

const CALL_TIMES_KEY = 'haalchaal.callTimesFromProfile';

/**
 * The family's call times, applied only when the family changed them since the phone
 * last looked, so times set on the parent's own setup screen are not undone on every
 * wake. On the first look, a phone with no calls armed yet takes the family's times; one
 * already set up on the phone keeps its own until the family changes them.
 */
export async function applyCallTimes(profileTimes: string[], ring: { setDailyTimes(t: string[]): void; getDailyTimes(): string[] }): Promise<boolean> {
  const times = cleanTimes(profileTimes);
  const key = JSON.stringify(times);
  const seen = await AsyncStorage.getItem(CALL_TIMES_KEY);
  if (seen === key) return false;
  await AsyncStorage.setItem(CALL_TIMES_KEY, key);
  if (seen === null && ring.getDailyTimes().length) return false;
  ring.setDailyTimes(times);
  return true;
}

// The family edits the profile from anywhere; the parent's phone picks the change
// up when the app wakes (opened, back in front, or opened by a ring) and, while it
// is open, straight away through Realtime. No push service yet, so a phone that is
// offline or asleep gets it the next time the app wakes online.

/** Fetches the profile and re-arms the medicine alarms only if the reminders changed. */
export async function refreshCare(): Promise<void> {
  const profile = await pairedCareProfile();
  if (!profile) return;
  if (profile.elder.addressAs) await setPairedName(profile.elder.addressAs);
  if (!Ring) return;
  // No daily calls without the parent's yes: the family's times wait until then.
  if (!needsConsent(await readConsent())) await applyCallTimes(profile.callTimes, Ring);
  const next = reminders(profile.medicines);
  if (!sameReminders(next, Ring.getMedicineReminders())) Ring.setMedicineReminders(next);
}

/** Listens for profile changes while the app is open; returns the unsubscribe. */
export function watchCare(): () => void {
  let stop = () => {};
  let closed = false;
  void pairedElderId().then((elderId) => {
    if (!elderId || closed) return;
    const channel = supabase
      .channel(`elder-${elderId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'elders', filter: `id=eq.${elderId}` }, () => void refreshCare())
      .subscribe();
    stop = () => void supabase.removeChannel(channel);
  });
  return () => {
    closed = true;
    stop();
  };
}
