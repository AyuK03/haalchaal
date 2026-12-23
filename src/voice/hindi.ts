import * as Speech from 'expo-speech';

import { hushForSpeech } from '../ui/music';

export type VoiceInfo = Pick<Speech.Voice, 'identifier' | 'name' | 'quality' | 'language'>;

const isHindi = (v: VoiceInfo) => /^hi([-_]|$)/i.test(v.language) || /^hin$/i.test(v.language);

// Saathi speaks as a woman ("मैं समझ गई"), so her voice must be a woman's. Google's Hindi
// voices hi-in-x-hia and -hic are female, -hid and -hie male; Apple's Lekha and Kiyara are female.
const FEMALE = /x-hi[ac]\b|female|lekha|kiyara/i;
const MALE = /x-hi[de]\b|(?<!fe)male|rishi/i;

/**
 * The best Hindi (India) voice on the phone, or null if there is none.
 * Prefers a female voice, then India, then higher quality, then one stored on the phone
 * (works offline). Ties go by identifier, so the same phone always gets the same voice.
 */
export function pickHindiVoice(voices: VoiceInfo[]): VoiceInfo | null {
  const name = (v: VoiceInfo) => `${v.identifier} ${v.name}`;
  const score = (v: VoiceInfo) =>
    (FEMALE.test(name(v)) ? 8 : MALE.test(name(v)) ? -8 : 0) +
    (/in$/i.test(v.language.replace('_', '-')) ? 4 : 0) +
    (v.quality === Speech.VoiceQuality.Enhanced ? 2 : 0) +
    (/local/i.test(v.identifier) ? 1 : 0) -
    (/network/i.test(v.identifier) ? 1 : 0);
  return voices.filter(isHindi).sort((a, b) => score(b) - score(a) || a.identifier.localeCompare(b.identifier))[0] ?? null;
}

let cached: Promise<VoiceInfo | null> | undefined;

/** The Hindi voice Saathi speaks with. Looked up once; null means the phone has no Hindi voice. */
export function hindiVoice(): Promise<VoiceInfo | null> {
  cached ??= Speech.getAvailableVoicesAsync()
    .then(pickHindiVoice)
    .catch(() => null);
  return cached;
}

/** Forget the cached voice, e.g. after the user installs Hindi voice data. */
export function refreshHindiVoice() {
  cached = undefined;
  return hindiVoice();
}

/**
 * Speaks Hindi with the chosen Hindi voice. Without one it still asks for hi-IN (some engines
 * map it), and the ring-test checklist shows the missing voice so it never fails silently.
 */
export function speakHindi(text: string, options: Speech.SpeechOptions = {}) {
  // The background music steps aside while Saathi speaks, and returns after.
  const release = hushForSpeech();
  const after =
    <A extends unknown[]>(fn?: (...a: A) => void) =>
    (...a: A) => {
      release();
      fn?.(...a);
    };
  void hindiVoice().then((voice) =>
    Speech.speak(text, {
      rate: 0.9,
      ...options,
      onDone: after(options.onDone),
      onStopped: after(options.onStopped),
      onError: after(options.onError),
      language: 'hi-IN',
      ...(voice ? { voice: voice.identifier } : {}),
    }),
  );
}
