import type { TurnResult } from '../../agent/turn';
import { addTurn, newRecord, summaryRow, summaryUpdate } from '../record';

const turn = (tools: TurnResult['tools'], alerts: TurnResult['alerts'] = []) => ({ tools, alerts, reply: 'ठीक है' }) as unknown as TurnResult;

describe('call record', () => {
  it('collects check-ins across turns into one summary for the family', () => {
    let rec = newRecord(0);
    rec = addTurn(rec, turn([{ tool: 'log_checkin', outing: 'park walk', people_met: ['Sharma ji'] }])).record;
    rec = addTurn(rec, turn([{ tool: 'log_checkin', mood: 'good', people_met: ['Sharma ji', 'Mrs Verma'] }])).record;
    rec = addTurn(rec, turn([{ tool: 'note_concern', text: 'knee pain' }, { tool: 'request_callback' }])).record;
    const row = summaryRow(rec, { elderId: 'e1', addressAs: 'Amma', now: 4 * 60_000 });
    expect(row).toMatchObject({ status: 'answered', mood: 'good', outing: 'park walk', people_met: ['Sharma ji', 'Mrs Verma'], minutes: 4 });
    expect(row.concerns).toEqual(['knee pain', 'Asked you to call.']);
    expect(row.summary).toBe('Amma talked with Saathi for 4 min. Went out: park walk. Met Sharma ji, Mrs Verma. Mood: good. Mentioned: knee pain. Asked you to call.');
  });

  it('alerts the family at once when the parent asks for a call, once per call', () => {
    const first = addTurn(newRecord(0), turn([{ tool: 'request_callback' }]));
    expect(first.newAlerts).toEqual([{ rule: 'callback_request', audience: 'family', severity: 'info' }]);
    expect(addTurn(first.record, turn([{ tool: 'request_callback' }])).newAlerts).toEqual([]);
  });

  it('keeps what was said, sleep and meals, and never reports "none" as an outing', () => {
    const rec = addTurn(newRecord(0), turn([{ tool: 'log_checkin', outing: 'none', sleep: 'poor', meals: 'skipped dinner' }]), 'neend nahi aa rahi').record;
    expect(rec.transcript).toEqual([{ who: 'parent', text: 'neend nahi aa rahi' }, { who: 'saathi', text: 'ठीक है' }]);
    expect(summaryRow(rec, { elderId: 'e1', addressAs: 'Maa', now: 60_000 })).toMatchObject({
      outing: null,
      summary: 'Maa talked with Saathi for 1 min. Not sleeping well. Meals: skipped dinner.',
    });
  });

  it("leads with the summariser's note and keeps the logged facts it missed", () => {
    const rec = addTurn(newRecord(0), turn([{ tool: 'log_checkin', people_met: ['Sharma ji'] }, { tool: 'request_callback' }])).record;
    const ai = { summary: 'They could not sleep and skipped dinner.', mood: 'low' as const, outing: null, people_met: [], concerns: ['Not sleeping well'] };
    expect(summaryRow(rec, { elderId: 'e1', addressAs: 'Maa', now: 120_000, ai })).toMatchObject({
      mood: 'low',
      people_met: ['Sharma ji'],
      concerns: ['Not sleeping well', 'Asked you to call.'],
      summary: 'Maa talked with Saathi for 2 min. They could not sleep and skipped dinner.',
    });
  });

  it("turns the summariser's note into an update of the facts-only row already queued", () => {
    const rec = addTurn(newRecord(0), turn([{ tool: 'log_checkin', people_met: ['Sharma ji'], mood: 'good' }])).record;
    const ai = { summary: 'They went to the temple.', mood: null, outing: 'temple', people_met: ['Rohit'], concerns: [] };
    const update = summaryUpdate(summaryRow(rec, { elderId: 'e1', addressAs: 'Maa', now: 60_000, ai }), 'row-1');
    expect(update).toEqual({
      summary_id: 'row-1',
      elder_id: 'e1',
      summary: 'Maa talked with Saathi for 1 min. They went to the temple.',
      mood: 'good', // the call's own reading stands when the summariser has none
      outing: 'temple',
      people_met: ['Sharma ji', 'Rohit'],
      concerns: [],
    });
    expect(update).not.toHaveProperty('slot'); // never moves or re-dates the call
  });

  it('raises each alert once per call', () => {
    const crisis = { rule: 'crisis_passive', audience: 'family', severity: 'high' } as const;
    const first = addTurn(newRecord(0), turn([], [crisis]));
    expect(first.newAlerts).toEqual([crisis]);
    expect(addTurn(first.record, turn([], [crisis])).newAlerts).toEqual([]);
  });

  it('says plainly when nothing came up', () => {
    const row = summaryRow(addTurn(newRecord(0), turn([])).record, { elderId: 'e1', addressAs: 'Papa ji', now: 30_000 });
    expect(row.summary).toBe('Papa ji talked with Saathi for 1 min. A short chat; nothing in particular came up.');
  });
});
