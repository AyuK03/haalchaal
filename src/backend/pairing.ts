import AsyncStorage from '@react-native-async-storage/async-storage';

import { ensureSignedIn, supabase } from './client';

const ELDER_KEY = 'haalchaal.elderId';

// Family side: email code sign-in (no links to open, works the same on web and phones).

export async function sendCode(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
  if (error) throw error;
}

export async function verifyCode(email: string, code: string) {
  const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
  if (error) throw error;
}

/** Signed in with an email (not the anonymous parent or demo account). */
export async function familyEmail(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  return user && !user.is_anonymous ? (user.email ?? null) : null;
}

export type ElderRow = { id: string; name: string; addressAs: string };

/** The family's first parent, if one is set up (RLS returns only the caller's families). */
export async function myElder(): Promise<ElderRow | null> {
  const { data, error } = await supabase.from('elders').select('id, profile').limit(1).maybeSingle();
  if (error) throw error;
  return data ? { id: data.id, name: data.profile?.elder?.name ?? '', addressAs: data.profile?.elder?.addressAs ?? '' } : null;
}

/** Creates the family and the parent's profile, for a first-time family admin. */
export async function addElder(name: string, addressAs: string): Promise<ElderRow> {
  const { data: familyId, error } = await supabase.rpc('create_family', { family_name: `${name.trim()} family` });
  if (error) throw error;
  const elder = { name: name.trim(), addressAs: addressAs.trim() };
  const { data, error: insertError } = await supabase.from('elders').insert({ family_id: familyId, profile: { elder } }).select('id').single();
  if (insertError) throw insertError;
  return { id: data.id, ...elder };
}

/** A 6-digit code, valid 15 minutes, that links the parent's phone. */
export async function newPairingCode(elderId: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_pairing_code', { elder: elderId });
  if (error) throw error;
  return data as string;
}

// Parent side: an anonymous account, linked to the parent by the code.

/** True when the code linked this phone; false for a wrong, used or expired code. */
export async function redeemCode(code: string): Promise<boolean> {
  await ensureSignedIn();
  const { data, error } = await supabase.rpc('redeem_pairing', { pairing_code: code.trim() });
  if (error) throw error;
  if (!data) return false;
  await AsyncStorage.setItem(ELDER_KEY, data as string);
  return true;
}

export const pairedElderId = () => AsyncStorage.getItem(ELDER_KEY);
