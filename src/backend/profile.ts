import AsyncStorage from '@react-native-async-storage/async-storage';

import { compileProfile, type AgentConfig } from '../profile/compile';
import { careProfileSchema, type CareProfile } from '../profile/schema';
import { supabase } from './client';
import { pairedElderId } from './pairing';

const CACHE_KEY = 'haalchaal.profile';

const parse = (raw: unknown): CareProfile | null => {
  const parsed = careProfileSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
};

/** The care profile last fetched on this phone, without going online (the Help button uses it). */
export const cachedCareProfile = async () => parse(JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? 'null'));

/**
 * The care profile the family wrote, on a paired phone; null elsewhere. The last
 * copy is kept on the phone, so calls, reminders and Help work offline too.
 */
export async function pairedCareProfile(): Promise<CareProfile | null> {
  const elderId = await pairedElderId();
  if (!elderId) return null;
  try {
    const { data } = await supabase.from('elders').select('profile').eq('id', elderId).maybeSingle();
    if (data?.profile) await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(data.profile));
  } catch {
    // offline: use the copy on the phone
  }
  return cachedCareProfile();
}

/** The care profile compiled for Saathi. */
export async function pairedProfile(): Promise<AgentConfig | null> {
  const profile = await pairedCareProfile();
  return profile ? compileProfile(profile) : null;
}
