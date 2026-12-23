import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

// Calm background music ("Calm - Calm Music" by leberch, assets/sounds/README.md) under every screen:
// soft, and silent whenever speech must be heard (Saathi talking, a voice note) and
// on screens that ask for quiet (a call, a ring, Help, recording). Phones start it
// at once. Browsers allow sound only after the first tap or key on a page they don't
// know yet, so the web tries at once and again on that first touch. Either side can
// turn it off; the choice is kept.

const KEY = 'haalchaal.music';
const VOLUME = 0.15;
const RESUME_MS = 500; // a breath after speech before the music comes back
const SPEECH_CAP_MS = 60_000; // a lost "speech done" never keeps the music off for long

export type MusicState = { on: boolean; quietScreens: number; speaking: number };

let state: MusicState = { on: true, quietScreens: 0, speaking: 0 };
let player: AudioPlayer | null = null;
let active = true; // the app is in front
let resume: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

/** Whether the music should be heard now. Pure, so it is tested. */
export const shouldPlay = (s: MusicState, appActive: boolean) => s.on && appActive && s.quietScreens === 0 && s.speaking === 0;

function apply() {
  try {
    if (shouldPlay(state, active)) {
      if (!player) {
        player = createAudioPlayer(require('../../assets/sounds/calm-loop.m4a'));
        player.loop = true;
        player.volume = VOLUME;
      }
      if (!player.playing) player.play();
    } else if (player?.playing) {
      player.pause();
    }
  } catch {
    // no audio on this device: stay silent
  }
}

function update(next: Partial<MusicState>, delay = 0) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
  clearTimeout(resume);
  if (delay) resume = setTimeout(apply, delay);
  else apply();
}

/** Starts the music system once, from the root layout. */
export function startMusic() {
  void AsyncStorage.getItem(KEY)
    .then((v) => update({ on: v !== 'off' }))
    .catch(() => apply());
  const sub = AppState.addEventListener('change', (s) => {
    active = s === 'active';
    apply();
  });
  if (Platform.OS !== 'web' || typeof document === 'undefined') return () => sub.remove();
  // Phone browsers unlock sound only on a finished tap (touchend, click), not when a finger lands.
  const kinds = ['click', 'touchend', 'pointerup', 'keydown'] as const;
  const firstTouch = () => {
    apply();
    // The web player says "playing" before the browser answers; look again once it has.
    setTimeout(() => {
      if (player?.playing || !state.on) kinds.forEach((k) => document.removeEventListener(k, firstTouch, true));
    }, 800);
  };
  kinds.forEach((k) => document.addEventListener(k, firstTouch, true));
  return () => {
    sub.remove();
    kinds.forEach((k) => document.removeEventListener(k, firstTouch, true));
  };
}

export function setMusicOn(on: boolean) {
  void AsyncStorage.setItem(KEY, on ? 'on' : 'off').catch(() => {});
  update({ on });
}

/** Quiet while some speech plays; returns the release (safe to call twice). Released by itself after a minute. */
export function hushForSpeech(): () => void {
  let done = false;
  const release = () => {
    if (done) return;
    done = true;
    clearTimeout(cap);
    update({ speaking: Math.max(0, state.speaking - 1) }, RESUME_MS);
  };
  const cap = setTimeout(release, SPEECH_CAP_MS);
  update({ speaking: state.speaking + 1 });
  return release;
}

/** A screen that needs quiet (a call, a ring, Help, recording) while `quiet` is true. */
export function useHush(quiet = true) {
  useEffect(() => {
    if (!quiet) return;
    update({ quietScreens: state.quietScreens + 1 });
    return () => update({ quietScreens: Math.max(0, state.quietScreens - 1) }, RESUME_MS);
  }, [quiet]);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useMusic = () => useSyncExternalStore(subscribe, () => state, () => state);
