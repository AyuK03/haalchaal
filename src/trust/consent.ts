// The parent's consent: what Saathi says, and how the family reads the answer.
// Pure, so it is tested. Changing the points below means a new CONSENT_VERSION:
// every parent then hears the new wording and answers again.

export const CONSENT_VERSION = 'hi-1';

/** One promise, in Hindi for the parent and in English underneath. */
export const CONSENT_POINTS: { hi: string; en: string }[] = [
  { hi: 'मैं साथी हूँ: एक कंप्यूटर की आवाज़, कोई इंसान नहीं।', en: 'I am Saathi, a computer voice, not a person.' },
  { hi: 'मैं रोज़ आपको फ़ोन करके आपका हालचाल पूछूँगी।', en: 'I will call you every day to ask how you are.' },
  {
    hi: 'आपके परिवार को बस बात का छोटा-सा हाल दिखेगा, और कोई ज़रूरी बात हो तो ख़बर।',
    en: 'Your family sees only a short summary of each call, and an alert if something is serious.',
  },
  { hi: 'आपकी आवाज़ रिकॉर्ड करके रखी नहीं जाती, परिवार को भी नहीं भेजी जाती।', en: 'Your voice is not recorded or kept, and never sent to your family.' },
  { hi: 'जिस दिन मन न हो, बस कहिए: "आज बात नहीं करनी"।', en: 'Any day you do not feel like talking, just say "आज बात नहीं करनी".' },
  { hi: 'आप कभी भी साथी बंद कर सकते हैं।', en: 'You can turn Saathi off at any time.' },
];

/** What Saathi speaks on the consent screen. */
export function consentScript(addressAs: string): string {
  const hello = addressAs.trim() ? `नमस्ते ${addressAs.trim()}।` : 'नमस्ते।';
  return [hello, ...CONSENT_POINTS.map((p) => p.hi), 'क्या ये ठीक है? ठीक हो तो "हाँ, ठीक है" दबाइए। नहीं तो "नहीं" दबाइए।'].join(' ');
}

/** What the phone remembers about the parent's answer. */
export type LocalConsent = {
  state: 'given' | 'declined' | 'withdrawn';
  at: string; // ISO time
  version: string | null;
  synced: boolean; // false until the database has it too
};

/** The parent must be asked (again): never asked, said no, turned it off, or heard older wording. */
export const needsConsent = (c: LocalConsent | null) => !c || c.state !== 'given' || c.version !== CONSENT_VERSION;

export type ConsentEvent = { event: 'given' | 'declined' | 'withdrawn'; at: string; version: string | null };

const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** The consent line on the family's settings screen. */
export function familyConsentLine(addressAs: string, consentAt: string | null, latest: ConsentEvent | null): { tone: 'given' | 'waiting' | 'off'; text: string } {
  if (consentAt) return { tone: 'given', text: `${addressAs} agreed to Saathi's calls on ${day(consentAt)}.` };
  if (latest?.event === 'withdrawn')
    return {
      tone: 'off',
      text: `${addressAs} turned Saathi off on ${day(latest.at)}. Daily calls are paused; the medicine reminders you set still ring.`,
    };
  if (latest?.event === 'declined')
    return {
      tone: 'off',
      text: `${addressAs} said no to Saathi on ${day(latest.at)}. Saathi will not call. Talk it over with ${addressAs}; their phone can ask again any time.`,
    };
  return { tone: 'waiting', text: `Waiting for ${addressAs}'s consent. Saathi will not call until ${addressAs} agrees on their own phone.` };
}
