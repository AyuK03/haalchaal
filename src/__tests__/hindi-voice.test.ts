import { VoiceQuality } from 'expo-speech';

import { pickHindiVoice } from '@/voice/hindi';

// The music system needs the phone's storage; voice picking does not.
jest.mock('@/ui/music', () => ({ hushForSpeech: () => () => {} }));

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

  it('always picks a female voice over a male one, whatever the quality', () => {
    const voices = [v('hi-in-x-hid-local', 'hi-IN', VoiceQuality.Enhanced), v('hi-in-x-hie-local', 'hi-IN', VoiceQuality.Enhanced), v('hi-in-x-hic-network', 'hi-IN')];
    expect(pickHindiVoice(voices)?.identifier).toBe('hi-in-x-hic-network');
    // The same choice whatever order the phone lists its voices in.
    expect(pickHindiVoice([...voices].reverse())?.identifier).toBe('hi-in-x-hic-network');
  });

  it('accepts underscore and three-letter language codes', () => {
    expect(pickHindiVoice([v('a', 'en_IN'), v('b', 'hi_IN')])?.identifier).toBe('b');
    expect(pickHindiVoice([v('c', 'hin')])?.identifier).toBe('c');
  });
});
