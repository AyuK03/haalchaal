import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '../backend/client';
import { pairedElderId } from '../backend/pairing';
import type { Point } from './place';

// The home pin, kept on the parent's phone too, so "Where am I?" works offline.

const HOME_KEY = 'haalchaal.home';
type Saved = Point & { elderId: string };

async function cached(elderId: string): Promise<Point | null> {
  const saved = JSON.parse((await AsyncStorage.getItem(HOME_KEY)) ?? 'null') as Saved | null;
  // A pin from a parent this phone is no longer linked to is never used.
  return saved?.elderId === elderId ? { lat: saved.lat, lng: saved.lng } : null;
}

/** The pin, refreshed from the family's copy when online within `waitMs`, else the copy on the phone. */
export async function homePin(waitMs = 3_000): Promise<Point | null> {
  const elderId = await pairedElderId();
  if (!elderId) return null;
  const fetchPin = async () => {
    const { data } = await supabase.from('elders').select('home_lat, home_lng').eq('id', elderId).maybeSingle();
    if (typeof data?.home_lat === 'number' && typeof data.home_lng === 'number') {
      await AsyncStorage.setItem(HOME_KEY, JSON.stringify({ elderId, lat: data.home_lat, lng: data.home_lng }));
    }
  };
  await Promise.race([fetchPin().catch(() => {}), new Promise((r) => setTimeout(r, waitMs))]);
  return cached(elderId);
}

/** "This is home": saves where the phone is now as the parent's home. Needs the internet. */
export async function setHomeHere(at: Point): Promise<void> {
  const elderId = await pairedElderId();
  if (!elderId) throw new Error('not paired');
  const { error } = await supabase.rpc('device_set_home', { lat: at.lat, lng: at.lng });
  if (error) throw error;
  await AsyncStorage.setItem(HOME_KEY, JSON.stringify({ elderId, lat: at.lat, lng: at.lng }));
}
