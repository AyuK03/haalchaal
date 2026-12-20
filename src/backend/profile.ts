import AsyncStorage from '@react-native-async-storage/async-storage';

import { compileProfile, type AgentConfig } from '../profile/compile';
import { careProfileSchema } from '../profile/schema';
import { supabase } from './client';
import { pairedElderId } from './pairing';

const CACHE_KEY = 'haalchaal.profile';

/**
 * The care profile the family wrote, compiled for Saathi, on a paired phone; null
 * elsewhere. The last copy is kept on the phone, so calls work offline too.
 */
export async function pairedProfile(): Promise<AgentConfig | null> {
  const elderId = await pairedElderId();
  if (!elderId) return null;
  let profile: unknown = null;
  try {
    const { data } = await supabase.from('elders').select('profile').eq('id', elderId).maybeSingle();
    profile = data?.profile ?? null;
    if (profile) await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(profile));
  } catch {
    // offline: use the copy on the phone
  }
  profile ??= JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? 'null');
  const parsed = careProfileSchema.safeParse(profile);
  return parsed.success ? compileProfile(parsed.data) : null;
}
