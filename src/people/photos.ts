import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '../backend/client';

// Family photos for "अपने लोग", in the private "photos" bucket, one folder per
// parent (migration 20261223090000). Shrunk on the family's phone first: the
// parent's phone shows them small and may be on a slow connection.

export const PHOTOS_BUCKET = 'photos';
const SIDE = 512;

/** The family picks a photo from the gallery (no permission needed); returns its stored path, or null if they cancel. */
export async function pickAndUploadPhoto(elderId: string): Promise<string | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return null;
  const resized = await ImageManipulator.manipulate(asset.uri).resize({ width: SIDE }).renderAsync();
  const saved = await resized.saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
  const bytes = await (await fetch(saved.uri)).arrayBuffer();
  const path = `${elderId}/${Crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(PHOTOS_BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}

// shortcut: replaced photos stay in the bucket until the parent's data is deleted; sweep unreferenced files if storage ever matters.

/** Short-lived links for the photos, by path; missing ones are left out. */
export async function photoUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data } = await supabase.storage.from(PHOTOS_BUCKET).createSignedUrls(paths, 3600);
  return Object.fromEntries((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl!]));
}
