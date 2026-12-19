import { VoiceQuality } from 'expo-speech';

import { pickHindiVoice } from '@/voice/hindi';

const v = (identifier: string, language: string, quality = VoiceQuality.Default) => ({ identifier, name: identifier, language, quality });

describe('pickHindiVoice', () => {
  it('never picks an English voice, even an Indian English one', () => {
    expect(pickHindiVoice([v('en-us-x-sfg-local', 'en-US'), v('en-in-x-ene-local', 'en-IN')])).toBeNull();
  });

  it('prefers Hindi (India), enhanced, stored on the phone', () => {
    const voices = [
      v('en-us-x-sfg-local', 'en-US', VoiceQuality.Enhanced),
      v('hi-in-x-hie-network', 'hi-IN', VoiceQuality.Enhanced),
      v('hi-in-x-hia-local', 'hi-IN', VoiceQuality.Enhanced),
      v('hi-in-x-hid-local', 'hi-IN'),
    ];
    expect(pickHindiVoice(voices)?.identifier).toBe('hi-in-x-hia-local');
  });

  it('accepts underscore and three-letter language codes', () => {
    expect(pickHindiVoice([v('a', 'en_IN'), v('b', 'hi_IN')])?.identifier).toBe('b');
    expect(pickHindiVoice([v('c', 'hin')])?.identifier).toBe('c');
  });
});
