import { TURN_TIMING, turnDetector, type TurnEvent } from '../turnTaking';

// Synthetic metering: one reading every 100 ms. A segment is [dBFS, ms].
type Seg = [number, number];

function run(segs: Seg[], timing = TURN_TIMING) {
  const d = turnDetector(timing);
  const events: { e: TurnEvent; at: number }[] = [];
  let at = 0;
  for (const [db, ms] of segs) {
    for (let i = 0; i < ms; i += 100) {
      at += 100;
      // A little wobble, like a real room.
      const e = d.feed(db + ((at / 100) % 3) - 1, at);
      if (e) events.push({ e, at });
    }
  }
  return { events, floor: d.floor() };
}

const QUIET = -55;
const VOICE = -25;

describe('turn-taking', () => {
  it('quiet room: speech, then a pause ends the turn', () => {
    const { events } = run([
      [QUIET, 1000],
      [VOICE, 2500],
      [QUIET, 3000],
    ]);
    expect(events.map((x) => x.e)).toEqual(['start', 'end']);
    const end = events[1].at;
    // Speech stopped at 3.5 s; the turn ends about 1.4 s later.
    expect(end).toBeGreaterThanOrEqual(3500 + TURN_TIMING.endSilenceMs);
    expect(end).toBeLessThanOrEqual(3500 + TURN_TIMING.endSilenceMs + 200);
  });

  it('steady noise that starts mid-listen is learnt, not heard as a voice for ever', () => {
    const { events } = run([
      [QUIET, 500],
      [-30, 40_000], // a fan or the TV turned up
    ]);
    expect(events.map((x) => x.e)).toEqual(['start', 'end']);
    expect(events[1].at).toBeLessThan(TURN_TIMING.maxSpeechMs);
  });

  it('noisy room: steady noise is learnt as the floor, the voice above it is heard', () => {
    const NOISE = -32;
    const { events, floor } = run([
      [NOISE, 1500],
      [-10, 2000],
      [NOISE, 3000],
    ]);
    expect(events.map((x) => x.e)).toEqual(['start', 'end']);
    expect(floor).toBeGreaterThan(-36);
  });

  it('a pause mid-sentence does not end the turn', () => {
    const { events } = run([
      [QUIET, 500],
      [VOICE, 2000],
      [QUIET, 1000], // thinking
      [VOICE, 2000],
      [QUIET, 2500],
    ]);
    expect(events.map((x) => x.e)).toEqual(['start', 'end']);
    expect(events[1].at).toBeGreaterThan(5500);
  });

  it('a very short reply waits a little longer before ending', () => {
    const { events } = run([
      [QUIET, 500],
      [VOICE, 600], // "हाँ…"
      [QUIET, 1700], // more than the normal gap, less than the longer one
      [VOICE, 2000],
      [QUIET, 2500],
    ]);
    expect(events.map((x) => x.e)).toEqual(['start', 'end']);
    expect(events[1].at).toBeGreaterThan(4800);
  });

  it('never speaks: silence after the no-speech timeout', () => {
    const { events } = run([[QUIET, 10_000]]);
    expect(events).toEqual([{ e: 'silence', at: TURN_TIMING.noSpeechMs }]);
  });

  it('a click or a cough is not a turn', () => {
    const { events } = run([
      [QUIET, 1000],
      [VOICE, 100], // click: too short to start
      [QUIET, 1000],
      [VOICE, 300], // cough: starts, but too little voice
      [QUIET, 8000],
    ]);
    expect(events.map((x) => x.e)).toEqual(['start', 'silence']);
  });

  it('a voice that never stops is cut off at the limit', () => {
    const talk: Seg[] = Array.from({ length: 40 }, (_, i) => (i % 2 ? [QUIET, 100] : [VOICE, 900])); // short breaths between phrases
    const { events } = run([[QUIET, 500], ...talk, ...talk]);
    expect(events.map((x) => x.e)).toEqual(['start', 'max']);
    expect(events[1].at).toBeLessThanOrEqual(500 + TURN_TIMING.maxSpeechMs + 200);
  });

  it("ignores Android's empty first reading", () => {
    const d = turnDetector();
    expect(d.feed(-160, 100)).toBeNull();
    expect(d.floor()).toBeUndefined();
    d.feed(QUIET, 200);
    expect(d.floor()).toBe(QUIET);
  });

  it('the end-of-turn gap is configurable', () => {
    const { events } = run(
      [
        [QUIET, 500],
        [VOICE, 2000],
        [QUIET, 1200],
        [VOICE, 2000],
        [QUIET, 3000],
      ],
      { ...TURN_TIMING, endSilenceMs: 1000 },
    );
    expect(events.map((x) => x.e)).toEqual(['start', 'end']);
    expect(events[1].at).toBeLessThan(3800); // the shorter gap ended it at the first pause
  });
});
