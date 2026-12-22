import { ALL_HEALTH_TERMS } from '../safety/output';
import { containsTerm, normalize } from '../safety/text';
import { conditionTerms, medicineWords, type ConditionId } from './health-terms';
import { careProfileSchema, type CareProfile, type CareProfileInput } from './schema';

/** What one call is allowed to talk about, derived only from the family's profile. */
export type AgentConfig = {
  elderName: string;
  addressAs: string;
  language: CareProfile['elder']['language'];
  gender: CareProfile['elder']['gender'];
  callMinutes: number;
  speech: { rate: number; volume: number };
  /** Conditions the family entered. Empty means: ask no health questions. */
  conditions: ConditionId[];
  medicines: CareProfile['medicines'];
  doctorAdvice: string[];
  /** Health words Saathi may say. Everything else in the health lexicon is blocked. */
  allowedHealthTerms: Set<string>;
  /** Life topics every call may cover, whatever the profile says. */
  lifeTopics: string[];
  routines: CareProfile['routines'];
  interests: string[];
  hometown?: string;
  people: CareProfile['people'];
  /** The family's answers to what the parent often asks. */
  answers: CareProfile['answers'];
  /** Play the gentle word-recall game in calls. */
  memoryGame: boolean;
  /** Names to replace with placeholders before text leaves the phone. */
  privateNames: string[];
};

export const lifeTopics = ['din kaisa raha', 'neend', 'khana', 'bahar gaye ya nahi', 'kisi se mile ya baat hui', 'mann kaisa hai'];

export function compileProfile(input: CareProfileInput): AgentConfig {
  const profile = careProfileSchema.parse(input);

  const conditions = [...new Set(profile.conditions)];
  const allowed = new Set<string>();
  for (const id of conditions) conditionTerms[id].forEach((t) => allowed.add(t.toLowerCase()));
  // A medicine's condition counts even if the family forgot to tick it.
  for (const med of profile.medicines) {
    allowed.add(med.name.toLowerCase());
    // "Metformin 500mg" must allow "metformin"; "Dolo 650" must allow "dolo".
    const name = normalize(med.name);
    ALL_HEALTH_TERMS.filter((t) => containsTerm(name, t)).forEach((t) => allowed.add(t));
    if (med.forCondition) {
      if (!conditions.includes(med.forCondition)) conditions.push(med.forCondition);
      conditionTerms[med.forCondition].forEach((t) => allowed.add(t.toLowerCase()));
    }
  }
  if (profile.medicines.length > 0) medicineWords.forEach((w) => allowed.add(w.toLowerCase()));

  const hearingRate = { normal: 0.95, reduced: 0.85, low: 0.78 } as const;

  return {
    elderName: profile.elder.name,
    addressAs: profile.elder.addressAs,
    language: profile.elder.language,
    gender: profile.elder.gender,
    callMinutes: profile.callMinutes,
    speech: { rate: hearingRate[profile.elder.hearing], volume: 1 },
    conditions,
    medicines: profile.medicines,
    doctorAdvice: profile.doctorAdvice,
    allowedHealthTerms: allowed,
    lifeTopics,
    routines: profile.routines,
    interests: profile.interests,
    hometown: profile.hometown,
    people: profile.people,
    answers: profile.answers,
    memoryGame: profile.memoryGame,
    privateNames: [profile.elder.name, ...profile.people.map((p) => p.name)].filter((n) => n.length >= 2),
  };
}

/** Medicines scheduled since the previous call, so a 7pm call asks about the 2pm dose, not tomorrow's. */
export function medicinesDue(config: AgentConfig, previousCall: string | null, thisCall: string) {
  const inWindow = (t: string) => {
    if (previousCall === null) return t <= thisCall;
    if (previousCall < thisCall) return t > previousCall && t <= thisCall;
    return t > previousCall || t <= thisCall; // window crosses midnight
  };
  return config.medicines.filter((m) => m.times.some(inWindow));
}
