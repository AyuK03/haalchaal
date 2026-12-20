import type { Llm } from '../../agent/turn';
import { summariseCall } from '../summarise';

const transcript = [
  { who: 'saathi' as const, text: 'नमस्ते माँ! आज दिन कैसा रहा?' },
  { who: 'parent' as const, text: 'Neend nahi aa rahi, Rohit se baat karni hai' },
];

describe('summariseCall', () => {
  it('reads the model note, with names hidden from the model and restored after', async () => {
    let sent = '';
    const llm: Llm = async (m) => {
      sent = m.map((x) => x.content).join('\n');
      return JSON.stringify({ summary: 'Could not sleep; wants to talk to [P1].', mood: 'low', outing: null, people_met: [], concerns: ['Not sleeping well'] });
    };
    const s = await summariseCall(llm, 'Maa', transcript, ['Rohit']);
    expect(sent).not.toContain('Rohit');
    expect(s).toEqual({ summary: 'Could not sleep; wants to talk to Rohit.', mood: 'low', outing: null, people_met: [], concerns: ['Not sleeping well'] });
  });

  it('gives null when the model fails or answers out of shape, so the logged facts are used', async () => {
    expect(await summariseCall(async () => 'not json', 'Maa', transcript)).toBeNull();
    expect(await summariseCall(async () => '{"mood":"low"}', 'Maa', transcript)).toBeNull();
    expect(await summariseCall(async () => Promise.reject(new Error('down')), 'Maa', transcript)).toBeNull();
  });

  it('skips the model when the parent said nothing', async () => {
    const llm = jest.fn();
    expect(await summariseCall(llm, 'Maa', [transcript[0]])).toBeNull();
    expect(llm).not.toHaveBeenCalled();
  });
});
