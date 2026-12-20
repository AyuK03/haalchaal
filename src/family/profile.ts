import { supabase } from '../backend/client';
import { careProfileSchema, type CareProfile } from '../profile/schema';
import { issueText, tidy } from '../profile/sections';

/** The parent's care profile as the family app edits it. */
export type ProfileDoc = { elderId: string; version: number; profile: CareProfile; canEdit: boolean };

export async function loadCareProfile(): Promise<ProfileDoc | null> {
  const { data, error } = await supabase.from('elders').select('id, family_id, profile, profile_version').limit(1).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const uid = (await supabase.auth.getSession()).data.session?.user.id ?? '';
  const { data: me } = await supabase.from('family_members').select('role').eq('family_id', data.family_id).eq('user_id', uid).maybeSingle();
  const parsed = careProfileSchema.safeParse(data.profile);
  // A profile from before the editor may hold only the names: start from those.
  const profile = parsed.success
    ? parsed.data
    : careProfileSchema.parse({ elder: { name: data.profile?.elder?.name || 'Parent', addressAs: data.profile?.elder?.addressAs || data.profile?.elder?.name || 'Parent' } });
  return { elderId: data.id, version: data.profile_version, profile, canEdit: me?.role === 'admin' };
}

/**
 * Checks the whole profile and saves it with the next version. Saves only over the
 * version that was opened, so two people editing at once never overwrite each other.
 */
export async function saveCareProfile(doc: ProfileDoc, next: CareProfile): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = careProfileSchema.safeParse(tidy(next));
  if (!parsed.success) return { ok: false, error: issueText(parsed.error.issues[0]) };
  const { data, error } = await supabase
    .from('elders')
    .update({ profile: parsed.data, profile_version: doc.version + 1, updated_at: new Date().toISOString() })
    .eq('id', doc.elderId)
    .eq('profile_version', doc.version)
    .select('id');
  if (error) return { ok: false, error: 'Could not save. Check the connection and try again.' };
  if (!data?.length) return { ok: false, error: 'Someone else changed the profile just now. Go back and open it again.' };
  return { ok: true };
}
