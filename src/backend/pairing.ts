import AsyncStorage from '@react-native-async-storage/async-storage';

import { Ring } from '../../modules/haalchaal-ring';
import { ensureSignedIn, supabase } from './client';

const ELDER_KEY = 'haalchaal.elderId';
const NAME_KEY = 'haalchaal.addressAs';
const ROLE_KEY = 'haalchaal.role';

/** Who uses this phone, chosen once on first launch. */
export type Role = 'parent' | 'family';
export const getRole = async () => (await AsyncStorage.getItem(ROLE_KEY)) as Role | null;
export const setRole = (role: Role) => AsyncStorage.setItem(ROLE_KEY, role);

/** Back to the first-launch choice: forgets the role, the pairing and any sign-in on this phone. */
export async function resetThisPhone() {
  // 'haalchaal.memory': what Saathi remembered about this parent stays with them, not the next user.
  await AsyncStorage.multiRemove([ROLE_KEY, ELDER_KEY, NAME_KEY, 'haalchaal.profile', 'haalchaal.memory']);
  Ring?.setMedicineReminders({}); // a phone no longer linked must not ring someone else's medicines
  await supabase.auth.signOut().catch(() => {});
}

// Family side: email code sign-in (no links to open, works the same on web and phones).

export async function sendCode(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw error;
}

export async function verifyCode(email: string, code: string) {
  // Digits only: codes copied from an email can carry spaces. Length is the project's setting (6–10).
  const { error } = await supabase.auth.verifyOtp({ email, token: code.replace(/\D/g, ''), type: 'email' });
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
  // Reuse a family left from an earlier, half-finished attempt instead of making a second one.
  const { data: session } = await supabase.auth.getSession();
  const { data: existing, error: findError } = await supabase
    .from('families')
    .select('id')
    .eq('created_by', session.session?.user.id ?? '')
    .limit(1)
    .maybeSingle();
  if (findError) throw findError;
  let familyId = existing?.id as string | undefined;
  if (!familyId) {
    const { data, error } = await supabase.rpc('create_family', { family_name: `${name.trim()} family` });
    if (error) throw error;
    familyId = data as string;
  }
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
  // A family member's own phone must not become the parent's device.
  if (await familyEmail()) throw new FamilyAccountError();
  const { data, error } = await supabase.rpc('redeem_pairing', { pairing_code: code.trim() });
  if (error) throw error;
  if (!data) return false;
  await AsyncStorage.multiSet([[ELDER_KEY, data as string], [ROLE_KEY, 'parent']]);
  // The paired phone may read its parent's profile: greet them as the family wrote it.
  const { data: elder } = await supabase.from('elders').select('profile').eq('id', data).maybeSingle();
  const addressAs = elder?.profile?.elder?.addressAs;
  if (typeof addressAs === 'string' && addressAs) await AsyncStorage.setItem(NAME_KEY, addressAs);
  return true;
}

export class FamilyAccountError extends Error {}

export const pairedElderId = () => AsyncStorage.getItem(ELDER_KEY);
export const pairedName = () => AsyncStorage.getItem(NAME_KEY);
export const setPairedName = (addressAs: string) => AsyncStorage.setItem(NAME_KEY, addressAs);
