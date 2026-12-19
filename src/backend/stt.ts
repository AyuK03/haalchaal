import { Platform } from 'react-native';

import { ensureSignedIn } from './client';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';
import { ProxyError } from './llm';

/** Sends one recorded turn to the stt function and returns the Hindi text. */
export async function transcribe(uri: string): Promise<string> {
  const token = await ensureSignedIn();
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    form.append('file', blob, blob.type.includes('webm') ? 'speech.webm' : 'speech.m4a');
  } else {
    // React Native uploads a local file from its uri.
    form.append('file', { uri, name: 'speech.m4a', type: 'audio/m4a' } as unknown as Blob);
  }
  const res = await fetch(`${SUPABASE_URL}/functions/v1/stt`, {
    method: 'POST',
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}` },
    body: form,
  });
  const body = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
  if (!res.ok || typeof body.text !== 'string') throw new ProxyError(body.error ?? 'unknown', res.status);
  return body.text;
}
