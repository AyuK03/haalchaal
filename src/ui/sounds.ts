import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

// Short, soft sounds for a few moments that matter. Sound is a nicety here:
// a failure (no audio, a browser blocking autoplay) never reaches the screen.

const SOURCES = {
  ambience: require('../../assets/sounds/intro-ambience.m4a'),
  chime: require('../../assets/sounds/chime.m4a'),
  success: require('../../assets/sounds/success.m4a'),
} as const;

export type SoundName = keyof typeof SOURCES;

const players: Partial<Record<SoundName, AudioPlayer>> = {};

export function playSound(name: SoundName, volume = 1) {
  try {
    const existing = players[name];
    if (!existing) {
      // First time: play as soon as it loads (rewinding a sound that hasn't loaded can fail).
      const player = createAudioPlayer(SOURCES[name]);
      players[name] = player;
      player.volume = volume;
      player.play();
      return;
    }
    existing.volume = volume;
    existing
      .seekTo(0)
      .catch(() => {})
      .then(() => existing.play());
  } catch {
    // no audio here: stay silent
  }
}

export function stopSound(name: SoundName) {
  try {
    players[name]?.pause();
  } catch {
    // nothing playing
  }
}
