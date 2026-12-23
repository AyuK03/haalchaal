import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import { hushForSpeech } from '../ui/music';
import { noteAudioUrl } from './notes';

// Plays one family voice note to the end. One note at a time; leaving the call or
// interrupting stops it.

let current: { player: AudioPlayer; finish: (ok: boolean) => void } | null = null;

/** Resolves true when the note played to the end, false if it could not play or was stopped. */
export async function playNote(path: string, maxMs = 75_000): Promise<boolean> {
  stopNote();
  const url = await noteAudioUrl(path).catch(() => null);
  if (!url) return false;
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
  const release = hushForSpeech(); // no music over the family's voice
  return new Promise((resolve) => {
    let player: AudioPlayer;
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      release();
      clearTimeout(guard);
      if (current?.player === player) current = null;
      try {
        player.pause();
        player.release();
      } catch {
        // already gone
      }
      resolve(ok);
    };
    const guard = setTimeout(() => finish(true), maxMs); // a note is at most 60 s
    try {
      player = createAudioPlayer(url);
      current = { player, finish };
      player.addListener('playbackStatusUpdate', (s) => s.didJustFinish && finish(true));
      player.play();
    } catch {
      finish(false);
    }
  });
}

export function stopNote() {
  current?.finish(false);
}
