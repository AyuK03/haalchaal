import { Ring } from '../../modules/haalchaal-ring';
import { supabase } from '../backend/client';
import { pairedElderId, setPairedName } from '../backend/pairing';
import { pairedCareProfile } from '../backend/profile';
import { reminders, sameReminders } from './plan';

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
