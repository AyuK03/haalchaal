import type { TurnResult } from '../agent/turn';

// One row per call for the pilot's numbers (public.traces): how fast Saathi answered,
// who answered each turn (code, the model, the fallback line) and which models.
// Times and counts only, never words. Pure, so the row is tested.

/** One spoken turn, in ms: transcribing, the checked reply, until her voice starts, and end of speech to first audio. */
export type Lap = { stt: number; reply: number; voice: number; first: number };

export type TurnStat = Pick<TurnResult, 'source' | 'modelCalls' | 'promptVersion'>;

/** Nearest-rank percentile; null with no values. */
const rank = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? Math.round(s[Math.max(0, Math.ceil(q * s.length) - 1)]) : null;
};

export function traceRow(o: { elderId: string; startedAt: number; turns: TurnStat[]; laps: Lap[]; models: string[] }) {
  const count = (...sources: TurnStat['source'][]) => o.turns.filter((t) => sources.includes(t.source)).length;
  const first = o.laps.map((l) => l.first);
  const full = o.laps.map((l) => l.stt + l.reply); // end of their speech to the whole checked reply
  return {
    elder_id: o.elderId,
    at: new Date(o.startedAt).toISOString(),
    prompt_version: o.turns[0]?.promptVersion ?? null,
    // "gpt-oss-120b>gpt-oss-20b": the models that answered, in the order they first did.
    provider: [...new Set(o.models.map((m) => m.split('/').pop()!))].join('>').slice(0, 40) || null,
    stage_ms: { first_audio_p50: rank(first, 0.5), first_audio_p90: rank(first, 0.9), reply_p50: rank(full, 0.5), reply_p90: rank(full, 0.9), timed_turns: o.laps.length },
    guard: {
      turns: o.turns.length,
      model_calls: o.turns.reduce((n, t) => n + t.modelCalls, 0),
      by_code: count('template', 'app'), // safety scripts and the medicine answer
      by_model: count('model'),
      by_fallback: count('fallback'),
    },
  };
}
