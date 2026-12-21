// The family circle's roles in plain words, and the delete confirmation: pure, so tested.

export type Role = 'admin' | 'member' | 'neighbour' | 'safety_contact';
export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', member: 'Family member', neighbour: 'Neighbour', safety_contact: 'Safety contact' };
export const ROLE_HELP: Record<Role, string> = {
  admin: 'Sees everything, edits the care profile, invites and removes people.',
  member: 'Sees the daily summaries, alerts and trends; can send notes.',
  neighbour: 'Someone nearby. Gets only urgent alerts (Help, an emergency); does not see daily summaries.',
  safety_contact: 'A trusted person outside the home. Gets urgent alerts, and alerts about mistreatment that the family does not see; does not see daily summaries.',
};

/** The typed confirmation for deleting: the parent's name as the family wrote it, any case. */
export const confirms = (typed: string, addressAs: string) => typed.trim().toLowerCase() === addressAs.trim().toLowerCase() && typed.trim().length > 0;
