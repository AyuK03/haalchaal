import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { isNewer } from './version';

// The Android app asks GitHub for the latest release at most once a day. The web app
// is always the latest, so it never asks.

const LATEST_URL = 'https://api.github.com/repos/AyuK03/haalchaal/releases/latest';
const CACHE_KEY = 'haalchaal.latestRelease';
const DAY_MS = 86_400_000;

/** This build's release tag, set by CI (android.yml); empty for local builds. */
export const BUILD_TAG = process.env.EXPO_PUBLIC_BUILD_TAG ?? '';

/** The newer release's tag, or null when this app is up to date (or nobody knows). */
export async function newerRelease(now = Date.now()): Promise<string | null> {
  if (Platform.OS !== 'android' || !BUILD_TAG) return null;
  try {
    const cached = JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? 'null') as { tag: string; at: number } | null;
    let tag = cached && now - cached.at < DAY_MS ? cached.tag : null;
    if (!tag) {
      const res = await fetch(LATEST_URL, { headers: { accept: 'application/vnd.github+json' } });
      if (!res.ok) return null;
      tag = ((await res.json()) as { tag_name?: string }).tag_name ?? '';
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ tag, at: now }));
    }
    return isNewer(tag, BUILD_TAG) ? tag : null;
  } catch {
    return null;
  }
}
