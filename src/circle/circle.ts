import { supabase } from '../backend/client';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../backend/config';
import type { ConsentEvent } from '../trust/consent';

// The family circle and the family's trust controls: members and roles, invites,
// the parent's consent, download and delete. Every rule (who may do what) is in the
// database (migration 20261222140000_trust.sql); these are thin calls.

import { type Role } from './roles';

export { confirms, ROLE_HELP, ROLE_LABEL, type Role } from './roles';

export type Member = { userId: string; role: Role; name: string | null; me: boolean };
export type Circle = {
  familyId: string;
  elderId: string;
  addressAs: string;
  myRole: Role;
  members: Member[];
  consentAt: string | null;
  latestConsent: ConsentEvent | null;
};

export async function loadCircle(): Promise<Circle | null> {
  const { data: session } = await supabase.auth.getSession();
  const me = session.session?.user.id;
  if (!me) return null;
  const { data: elder, error } = await supabase.from('elders').select('id, family_id, profile, consent_at').limit(1).maybeSingle();
  if (error) throw error;
  if (!elder) return null;
  const [members, consent] = await Promise.all([
    supabase.from('family_members').select('user_id, role, display_name').eq('family_id', elder.family_id).order('created_at'),
    supabase.from('consent_log').select('event, version, at').eq('elder_id', elder.id).order('at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (members.error) throw members.error;
  const list: Member[] = (members.data ?? []).map((m) => ({ userId: m.user_id, role: m.role as Role, name: m.display_name, me: m.user_id === me }));
  return {
    familyId: elder.family_id,
    elderId: elder.id,
    addressAs: (elder.profile as { elder?: { addressAs?: string } } | null)?.elder?.addressAs || 'your parent',
    myRole: list.find((m) => m.me)?.role ?? 'member',
    members: list,
    consentAt: elder.consent_at,
    latestConsent: (consent.data as ConsentEvent | null) ?? null,
  };
}

/** An 8-letter code, valid for 3 days and once. */
export async function createInvite(familyId: string, role: Exclude<Role, 'admin'>): Promise<string> {
  const { data, error } = await supabase.rpc('create_invite', { fam: familyId, invite_role: role });
  if (error) throw error;
  return data as string;
}

/** Joins the family behind a code; null when the code is wrong, used or expired. */
export async function redeemInvite(code: string, name: string): Promise<{ familyId: string; role: Role } | null> {
  const { data, error } = await supabase.rpc('redeem_invite', { invite_code: code, display_name: name });
  if (error) throw error;
  const r = data as { family_id: string; role: Role } | null;
  return r ? { familyId: r.family_id, role: r.role } : null;
}

export async function changeRole(familyId: string, userId: string, role: Role): Promise<void> {
  const { error } = await supabase.from('family_members').update({ role }).eq('family_id', familyId).eq('user_id', userId);
  if (error) throw friendly(error);
}

export async function removeMember(familyId: string, userId: string): Promise<void> {
  const { error } = await supabase.from('family_members').delete().eq('family_id', familyId).eq('user_id', userId);
  if (error) throw friendly(error);
}

/** The database keeps at least one admin; say so plainly. */
function friendly(e: { code?: string; message: string }): Error {
  return new Error(e.code === '23514' ? 'A family needs at least one admin. Make someone else admin first.' : e.message);
}

/** Everything held about the parent, as JSON (admins only). */
export async function exportElder(elderId: string): Promise<string> {
  const { data, error } = await supabase.rpc('export_elder_data', { elder: elderId });
  if (error) throw error;
  return JSON.stringify(data, null, 2);
}

async function deleteCall(body: object): Promise<void> {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new Error('Sign in again first.');
  const res = await fetch(`${SUPABASE_URL}/functions/v1/delete-account`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Could not delete (${res.status}).`);
}

/** Deletes every row and voice note about the parent (admins only). Cannot be undone. */
export const deleteElder = (elderId: string) => deleteCall({ scope: 'elder', elder_id: elderId });

/** Deletes the caller's sign-in; a family where they were the only admin goes too. */
export const deleteMyAccount = () => deleteCall({ scope: 'account' });
