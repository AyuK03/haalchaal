// Hands-free turn-taking: decides from the microphone level alone when the parent
// has started speaking and when they have finished, so nobody has to tap.
// Fed one level reading (dBFS) about every 100 ms while Saathi is listening.

export type TurnTiming = {
  /** dB above the room's noise floor that counts as a voice. */
  startMargin: number;
  /** Once speaking, dB above the floor that still counts (hysteresis: soft word endings stay in). */
  holdMargin: number;
  /** Voice must last this long before it counts as the parent speaking (a click or a cup set down does not). */
  startMs: number;
  /** Less voice than this in total is a cough or a knock, not a turn: keep waiting. */
  minSpeechMs: number;
  /** Quiet this long after speaking ends the turn. Elders pause mid-sentence, so not shorter. */
  endSilenceMs: number;
  /** A reply shorter than this ("हाँ…", "अच्छा…") is often a pause to think: wait extraMs longer. */
  shortSpeechMs: number;
  extraMs: number;
  /** One turn is cut off after this long, so steady noise can't hold the line open. */
  maxSpeechMs: number;
  /** Nobody spoke within this long after listening began. */
  noSpeechMs: number;
};

export const TURN_TIMING: TurnTiming = {
  startMargin: 10,
  holdMargin: 6,
  startMs: 200,
  minSpeechMs: 400,
  endSilenceMs: 1400,
  shortSpeechMs: 1500,
  extraMs: 600,
  maxSpeechMs: 30_000,
  noSpeechMs: 8_000,
};

/** start: the parent began speaking. end: their turn is over. max: cut off at the limit. silence: nobody spoke. */
export type TurnEvent = 'start' | 'end' | 'max' | 'silence';

const QUIET_RISE = 0.2; // share of the gap the floor closes per reading when the room just got louder
const LOUD_RISE = 0.1; // dB per reading while it sounds like a voice: steady noise is learnt in seconds, a voice is not

/**
 * A detector for one listening session. `feed(level, atMs)` takes a metering reading and
 * the ms since listening began, and returns an event when something changes.
 * Readings at or below -159 dB are "no reading" (Android's first sample), never silence to learn from.
 */
export function turnDetector(t: TurnTiming = TURN_TIMING) {
  let floor: number | undefined;
  let last = 0; // time of the previous reading
  let voicedRun = 0; // ms of unbroken voice while waiting for a start
  let speaking = false;
  let startedAt = 0;
  let voiced = 0; // ms of voice since the start
  let quietSince: number | undefined;
  let done = false;

  return {
    /** The learnt noise floor in dBFS, for the debug line. */
    floor: () => floor,
    feed(level: number, at: number): TurnEvent | null {
      if (done) return null;
      const dt = Math.max(0, at - last);
      last = at;
      const valid = level > -159;
      const db = Math.min(0, Math.max(-90, level));
      if (valid) floor ??= db;

      const loud = valid && floor !== undefined && db > floor + (speaking ? t.holdMargin : t.startMargin);
      // The floor drops at once to anything quieter, and rises slowly: the minimum of the room, not of the voice.
      if (valid && floor !== undefined) floor = db < floor ? db : loud ? floor + LOUD_RISE : floor + (db - floor) * QUIET_RISE;

      if (!speaking) {
        voicedRun = loud ? voicedRun + dt : 0;
        if (voicedRun >= t.startMs) {
          speaking = true;
          startedAt = at - voicedRun;
          voiced = voicedRun;
          quietSince = undefined;
          return 'start';
        }
        if (at >= t.noSpeechMs) {
          done = true;
          return 'silence';
        }
        return null;
      }

      if (loud) {
        voiced += dt;
        quietSince = undefined;
      } else quietSince ??= at;
      if (at - startedAt >= t.maxSpeechMs) {
        done = true;
        return 'max';
      }
      const wait = t.endSilenceMs + (voiced < t.shortSpeechMs ? t.extraMs : 0);
      if (quietSince !== undefined && at - quietSince >= wait) {
        if (voiced < t.minSpeechMs) {
          // A cough or a knock: forget it and keep listening (the no-speech clock keeps running).
          speaking = false;
          voicedRun = 0;
          if (at >= t.noSpeechMs) {
            done = true;
            return 'silence';
          }
          return null;
        }
        done = true;
        return 'end';
      }
      return null;
    },
  };
}
