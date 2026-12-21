import * as Crypto from 'expo-crypto';

import { supabase } from '../backend/client';
import { transcribe } from '../backend/stt';
import type { NoteRow } from './check';

// Family notes in the database and the private "notes" bucket (voice notes live in
// "<elder id>/<file>"). Storage and row access are enforced by RLS (migration
// 20261222100000); these are thin calls.

const COLUMNS = 'id, text, audio_path, from_name, created_at, delivered_at';
export const MAX_TEXT = 500;
export const MAX_SECONDS = 60;

/** Notes waiting for the parent's next call, oldest first. */
export async function pendingNotes(elderId: string): Promise<NoteRow[]> {
  const { data, error } = await supabase.from('notes').select(COLUMNS).eq('elder_id', elderId).is('delivered_at', null).order('created_at').limit(5);
  if (error) throw error;
  return (data ?? []) as NoteRow[];
}

/** The newest note already played in a call, for the parent's home screen. */
export async function latestPlayedNote(elderId: string): Promise<NoteRow | null> {
  const { data, error } = await supabase
    .from('notes')
    .select(COLUMNS)
    .eq('elder_id', elderId)
    .not('delivered_at', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as NoteRow | null;
}

/** Only the parent's paired phone may call this (the function checks). */
export async function markDelivered(id: string): Promise<void> {
  await supabase.rpc('mark_note_delivered', { note_id: id });
}

/** A short-lived link to a voice note. */
export async function noteAudioUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from('notes').createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}

/** The family's sent notes, newest first. */
export async function listNotes(elderId: string): Promise<NoteRow[]> {
  const { data, error } = await supabase.from('notes').select(COLUMNS).eq('elder_id', elderId).order('created_at', { ascending: false }).limit(20);
  if (error) throw error;
  return (data ?? []) as NoteRow[];
}

async function authorId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Sign in again to send a note.');
  return id;
}

export async function sendTextNote(elderId: string, fromName: string, text: string): Promise<void> {
  const body = text.trim().slice(0, MAX_TEXT);
  if (!body) throw new Error('Write a few words first.');
  const { error } = await supabase.from('notes').insert({ elder_id: elderId, author_id: await authorId(), text: body, from_name: fromName.trim().slice(0, 40) || null });
  if (error) throw error;
}

const TRANSCRIBE_MS = 20_000;

/**
 * Uploads the recording, then the note that points at it, with its words written out:
 * the written words get the same money and medicine check as a typed note, and Saathi
 * knows what the note said. Without them the note still goes (see openingSteps).
 */
export async function sendVoiceNote(elderId: string, fromName: string, uri: string, web: boolean): Promise<void> {
  const author = await authorId();
  const words = await Promise.race([transcribe(uri).catch(() => ''), new Promise<string>((r) => setTimeout(() => r(''), TRANSCRIBE_MS))]);
  const path = `${elderId}/${Crypto.randomUUID()}.${web ? 'webm' : 'm4a'}`;
  const audio = await (await fetch(uri)).arrayBuffer();
  const upload = await supabase.storage.from('notes').upload(path, audio, { contentType: web ? 'audio/webm' : 'audio/mp4', upsert: false });
  if (upload.error) throw upload.error;
  const { error } = await supabase.from('notes').insert({ elder_id: elderId, author_id: author, audio_path: path, text: words.trim().slice(0, MAX_TEXT) || null, from_name: fromName.trim().slice(0, 40) || null });
  if (error) throw error;
}
