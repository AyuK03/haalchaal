import * as Speech from 'expo-speech';

export type VoiceInfo = Pick<Speech.Voice, 'identifier' | 'name' | 'quality' | 'language'>;

const isHindi = (v: VoiceInfo) => /^hi([-_]|$)/i.test(v.language) || /^hin$/i.test(v.language);

/**
 * The best Hindi (India) voice on the phone, or null if there is none.
 * Prefers India, then higher quality, then a voice stored on the phone (works offline).
 */
export function pickHindiVoice(voices: VoiceInfo[]): VoiceInfo | null {
  const score = (v: VoiceInfo) =>
    (/in$/i.test(v.language.replace('_', '-')) ? 4 : 0) +
    (v.quality === Speech.VoiceQuality.Enhanced ? 2 : 0) +
    (/local/i.test(v.identifier) ? 1 : 0) -
    (/network/i.test(v.identifier) ? 1 : 0);
  return voices.filter(isHindi).sort((a, b) => score(b) - score(a))[0] ?? null;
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
  void hindiVoice().then((voice) =>
    Speech.speak(text, { rate: 0.9, ...options, language: 'hi-IN', ...(voice ? { voice: voice.identifier } : {}) }),
  );
}
