import { makeRedactor } from '../agent/pii';
import type { CareProfile } from '../profile/schema';
import type { SummaryRow } from './fromRows';

// The call coach sends the last few days' summaries to the model. As in a call, names
// become placeholders ([P1]) and numbers are dropped before they leave the family's
// phone, and the names are put back into the hooks that come back. "Amma" stays: it is
// a word for a mother, not a name.

/** Names the family knows: the parent's, the people and contacts in the profile, and everyone met in these calls. */
export function coachNames(profile: CareProfile | null, rows: Pick<SummaryRow, 'people_met'>[]): string[] {
  return [
    ...(profile ? [profile.elder.name, ...profile.people.map((p) => p.name), ...profile.emergencyContacts.map((c) => c.name)] : []),
    ...rows.flatMap((r) => r.people_met ?? []),
  ];
}

/** The request body with names and numbers hidden, and how to restore names in the reply. */
export function privateCoachRequest(addressAs: string, rows: SummaryRow[], names: string[]) {
  const r = makeRedactor(names);
  const hide = (s: string | null | undefined) => (s ? r.redact(s) : s);
  return {
    body: {
      addressAs: addressAs.slice(0, 40),
      // oldest first, as the function expects; only the fields it accepts
      summaries: [...rows].reverse().map(({ status, mood, outing, people_met, concerns, summary }) => ({
        status,
        mood,
        outing: hide(outing),
        people_met: (people_met ?? []).map((p) => r.redact(p)),
        concerns: (concerns ?? []).map((c) => r.redact(c)),
        summary: hide(summary),
      })),
    },
    restore: r.restore,
  };
}
