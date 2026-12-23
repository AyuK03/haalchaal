import { traceRow, type Lap, type TurnStat } from '../trace';

const turn = (source: TurnStat['source'], modelCalls = source === 'model' ? 1 : 0): TurnStat => ({ source, modelCalls, promptVersion: 'saathi-2026-12-23.2' });
const lap = (first: number, stt = 800, reply = 1500): Lap => ({ stt, reply, voice: 300, first });

describe('the call trace', () => {
  it('counts who answered each turn, the model calls and the timings, and never any words', () => {
    const row = traceRow({
      elderId: 'e1',
      startedAt: Date.parse('2026-12-21T04:30:00Z'),
      turns: [turn('model'), turn('model', 2), turn('template'), turn('app'), turn('fallback', 2), turn('model')],
      laps: [lap(1200), lap(1400), lap(1100), lap(4000), lap(1300, 900, 2600)],
      models: ['openai/gpt-oss-120b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
    });
    expect(row).toEqual({
      elder_id: 'e1',
      at: '2026-12-21T04:30:00.000Z',
      prompt_version: 'saathi-2026-12-23.2',
      provider: 'gpt-oss-120b>gpt-oss-20b',
      stage_ms: { first_audio_p50: 1300, first_audio_p90: 4000, reply_p50: 2300, reply_p90: 3500, timed_turns: 5 },
      guard: { turns: 6, model_calls: 6, by_code: 2, by_model: 3, by_fallback: 1 },
    });
    expect(JSON.stringify(row)).not.toMatch(/[\u0900-\u097F]/);
  });

  it('leaves timings empty for a written chat and the model path empty when no model answered', () => {
    const row = traceRow({ elderId: 'e1', startedAt: 0, turns: [turn('template')], laps: [], models: [] });
    expect(row.stage_ms).toEqual({ first_audio_p50: null, first_audio_p90: null, reply_p50: null, reply_p90: null, timed_turns: 0 });
    expect(row.provider).toBeNull();
    expect(row.guard).toMatchObject({ turns: 1, model_calls: 0, by_code: 1 });
  });
});
