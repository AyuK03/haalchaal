import type { CareProfile } from '../profile/schema';

export type Person = CareProfile['people'][number];

/** What Saathi says for a face: "ये रोहित हैं। रिश्ता: बेटा। लंदन में रहता है।" (no gendered grammar to get wrong). */
export function whoLine(x: Person): string {
  const end = (s: string) => (/[।.!?]$/.test(s) ? s : `${s}।`);
  return [`ये ${x.name.trim()} हैं।`, x.relation.trim() ? `रिश्ता: ${end(x.relation.trim())}` : '', x.about?.trim() ? end(x.about.trim()) : ''].filter(Boolean).join(' ');
}

/** Shown on a phone that is not paired yet, so the screen can be tried. */
export const SAMPLE_PEOPLE: Person[] = [
  { name: 'रोहित', relation: 'बेटा', about: 'लंदन में रहता है, हर रविवार फ़ोन करता है।' },
  { name: 'प्रिया', relation: 'बेटी', about: 'पुणे में रहती है।' },
  { name: 'आरव', relation: 'पोता', about: 'रोहित का बेटा, आठ साल का है।' },
  { name: 'शर्मा जी', relation: 'पड़ोसी', about: 'बगल वाले घर में रहते हैं, शाम को पार्क में मिलते हैं।' },
];
