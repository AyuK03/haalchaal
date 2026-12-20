import type { TurnResult } from '../../agent/turn';
import { addTurn, newRecord, summaryRow } from '../record';

const turn = (tools: TurnResult['tools'], alerts: TurnResult['alerts'] = []) => ({ tools, alerts }) as unknown as TurnResult;

describe('call record', () => {
  it('collects check-ins across turns into one summary for the family', () => {
    let rec = newRecord(0);
    rec = addTurn(rec, turn([{ tool: 'log_checkin', outing: 'park walk', people_met: ['Sharma ji'] }])).record;
    rec = addTurn(rec, turn([{ tool: 'log_checkin', mood: 'good', people_met: ['Sharma ji', 'Mrs Verma'] }])).record;
    rec = addTurn(rec, turn([{ tool: 'note_concern', text: 'knee pain' }, { tool: 'request_callback' }])).record;
    const row = summaryRow(rec, { elderId: 'e1', addressAs: 'Amma', now: 4 * 60_000 });
    expect(row).toMatchObject({ status: 'answered', mood: 'good', outing: 'park walk', people_met: ['Sharma ji', 'Mrs Verma'], minutes: 4 });
    expect(row.concerns).toEqual(['knee pain', 'Asked you to call']);
    expect(row.summary).toBe('Amma talked with Saathi for 4 min. Went out: park walk. Met Sharma ji, Mrs Verma. Mood: good. Mentioned: knee pain. Asked you to call.');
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
