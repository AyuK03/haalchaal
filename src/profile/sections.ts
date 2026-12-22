import { display } from '../ui/time';
import { conditionLabels } from './health-terms';
import type { CareProfile } from './schema';

// The family's care profile editor: one screen per section, each with a short
// summary on the overview. Pure, so the summaries and the checks are tested.

export const SECTIONS = {
  about: 'About',
  calls: 'Daily calls',
  medicines: 'Medicines',
  contacts: 'Emergency contacts',
  routines: 'Routines',
  interests: 'Interests',
  people: 'Important people',
  answers: 'Things they often ask',
  conditions: 'Conditions',
  home: 'Home',
} as const;
export type Section = keyof typeof SECTIONS;
export const isSection = (s: unknown): s is Section => typeof s === 'string' && s in SECTIONS;

const LANGUAGE = { hi: 'Hindi', hinglish: 'Hinglish', en: 'English' } as const;
const HEARING = { normal: 'hears well', reduced: 'a little hard of hearing', low: 'hard of hearing' } as const;

const list = (xs: string[], none: string) => (xs.length ? xs.join(', ') : none);

export function sectionSummary(section: Section, p: CareProfile): string {
  switch (section) {
    case 'about':
      return `${p.elder.name}, called “${p.elder.addressAs}” · ${LANGUAGE[p.elder.language]} · ${HEARING[p.elder.hearing]}`;
    case 'calls': {
      const times = [...p.callTimes].sort().map((t) => `${display(t).clock} ${display(t).en}`);
      return `Saathi calls at ${times.join(', ')} · about ${p.callMinutes} min${p.memoryGame ? ' · with the memory games' : ''}`;
    }
    case 'medicines': {
      if (!p.medicines.length) return 'None. Add medicines and their times to have reminders ring on the parent’s phone.';
      const times = [...new Set(p.medicines.flatMap((m) => m.times))].sort().map((t) => `${display(t).clock} ${display(t).en}`);
      return `${p.medicines.length} ${p.medicines.length === 1 ? 'medicine' : 'medicines'}${times.length ? ` · reminders at ${times.join(', ')}` : ' · no reminder times yet'}`;
    }
    case 'contacts':
      return p.emergencyContacts.length
        ? `Help reaches ${p.emergencyContacts.map((c) => c.name).join(' → ')}`
        : 'None yet. Until you add someone, the Help button can only offer 112.';
    case 'routines':
      return list(p.routines.map((r) => r.label), 'None');
    case 'interests':
      return list([...p.interests, ...(p.hometown ? [`from ${p.hometown}`] : [])], 'None');
    case 'people': {
      if (!p.people.length) return 'None. Add family with a photo: they show on the parent’s phone under “अपने लोग”.';
      const photos = p.people.filter((x) => x.photoUri).length;
      return `${list(p.people.map((x) => (x.relation ? `${x.name} (${x.relation})` : x.name)), 'None')}${photos ? ` · ${photos} with a photo` : ''}`;
    }
    case 'answers':
      return p.answers.length
        ? `${p.answers.length} ${p.answers.length === 1 ? 'answer' : 'answers'}: ${p.answers.map((a) => `“${a.asks}”`).join(', ')}`
        : 'None. Write the answer once; Saathi gives it calmly every time they ask.';
    case 'conditions':
      return list(p.conditions.map((c) => conditionLabels[c].en), 'None: Saathi asks no health questions');
    case 'home':
      return list([p.home?.landmark, p.home?.address].filter((x): x is string => !!x), 'No landmark yet. “Where am I?” tells them how to know home.');
  }
}

const tidyHome = (h: CareProfile['home']) => {
  const landmark = h?.landmark?.trim() || undefined;
  const address = h?.address?.trim() || undefined;
  return landmark || address ? { landmark, address } : undefined;
};

/** Blank optional fields become absent, and phone numbers lose their spaces, before the checks. */
export function tidy(p: CareProfile): CareProfile {
  return {
    ...p,
    medicines: p.medicines.map(({ dose, ...m }) => ({ ...m, ...(dose?.trim() ? { dose } : {}) })),
    emergencyContacts: p.emergencyContacts.map(({ email, ...c }) => ({ ...c, phone: c.phone.replace(/[\s\-().]/g, ''), ...(email?.trim() ? { email: email.trim() } : {}) })),
    interests: p.interests.filter((x) => x.trim()),
    people: p.people.map(({ about, phone, ...x }) => ({
      ...x,
      ...(about?.trim() ? { about: about.trim() } : {}),
      ...(phone?.trim() ? { phone: phone.replace(/[\s\-().]/g, '') } : {}),
    })),
    answers: p.answers.filter((a) => a.asks.trim() || a.say.trim()),
    hometown: p.hometown?.trim() || undefined,
    home: tidyHome(p.home),
  };
}

const FIELD: Record<string, string> = {
  elder: 'About ›',
  name: 'name',
  addressAs: 'what Saathi calls them',
  medicines: 'Medicine',
  emergencyContacts: 'Contact',
  routines: 'Routine',
  people: 'Person',
  answers: 'Answer',
  asks: 'question',
  say: 'answer',
  about: 'about them',
  interests: 'Interest',
  label: 'name',
  dose: 'dose',
  times: 'time',
  phone: 'phone',
  email: 'email',
  relation: 'relation',
};

/** "Contact 2 › phone: Use the international format…" from a check that failed. */
export function issueText(issue: { path: PropertyKey[]; message: string }): string {
  const parts: string[] = [];
  issue.path.forEach((k, i) => {
    if (typeof k !== 'number') parts.push(FIELD[String(k)] ?? String(k));
    else if (issue.path[i - 1] !== 'times' && parts.length) parts[parts.length - 1] += ` ${k + 1} ›`;
  });
  const where = parts.join(' ').replace(/ ›$/, '');
  return where ? `${where}: ${issue.message}` : issue.message;
}
