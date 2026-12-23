import { newCall, type ChatMessage, type Llm } from '../../agent/turn';
import { addMemories, addRecap, emptyBook } from '../../memory/memories';
import { compileProfile } from '../../profile/compile';
import { converse, newConversation } from '../conversation';
import { newRecord } from '../record';

const config = compileProfile({
  elder: { name: 'Kamla Devi', addressAs: 'Amma' },
  hometown: 'Almora',
  medicines: [{ name: 'Metformin', dose: '1 goli', times: ['08:00'] }],
});
const json = (reply: string, extra: Record<string, unknown> = {}) => JSON.stringify({ risk: 'none', reply, cited_memory_ids: [], tools: [], end_call: false, ...extra });

function scripted(answers: string[]) {
  const sent: ChatMessage[][] = [];
  const llm: Llm = async (messages) => {
    sent.push(messages);
    return answers.shift() ?? json('अच्छा जी।');
  };
  return { llm, sent };
}

describe('a whole call through the conversation layer', () => {
  it('follows up, asks about the unconfirmed dose, plays the game and scores it', async () => {
    let book = addMemories(emptyBook(), [{ tool: 'save_memory', text: 'ghutne me dard tha', follow_up: true }], '2026-12-21');
    book = addRecap(book, { ...newRecord(0), turns: 2, mood: 'okay', concerns: [] }, '2026-12-21');
    const conv = newConversation({ config, book, log: [], notes: [], now: new Date('2026-12-22T10:00:00'), rand: () => 0.3 });
    expect(conv.plan.followUp).toBe('m1');
    expect(conv.doses).toEqual([{ slot: '2026-12-22T08:00', name: 'Metformin' }]);

    const m = scripted([json('घुटना अब कैसा है?', { cited_memory_ids: ['m1'] })]);
    const call = newCall();
    const o = { partOfDay: 'morning' as const, minutesLeft: 4, llm: m.llm };

    const r1 = await converse(conv, call, 'theek hu beta', config, o);
    expect(r1.reply).toContain('घुटना');
    expect(m.sent[0][0].content).toContain('[m1]');
    expect(m.sent[0].at(-1)?.content).toContain('Metformin'); // today's dose rides in the turn's note

    const r2 = await converse(conv, call, 'haan dawai le li', config, o);
    expect(r2.reply).toContain('तीन शब्द याद रखिएगा');
    expect(call.history.at(-1)?.content).toBe(r2.reply); // the model sees the game line next turn

    const words = conv.plan.game!.words;
    await converse(conv, call, 'chai pee li', config, o);
    await converse(conv, call, 'mandir gayi thi', config, { ...o, minutesLeft: 2 });
    expect(conv.plan.game!.step).toBe('asked');
    await converse(conv, call, words.map((w) => w.variants[0]).join(' '), config, o);
    expect(conv.plan.game!.step).toBe('done');
    expect(conv.plan.game!.recalled).toHaveLength(3);
  });

  it('a crisis line stops the game and adds nothing after the script', async () => {
    const conv = newConversation({ config, book: emptyBook(), log: [], notes: [], now: new Date('2026-12-22T10:00:00'), rand: () => 0.3 });
    const call = newCall();
    const m = scripted([]);
    const o = { partOfDay: 'morning' as const, minutesLeft: 4, llm: m.llm };
    await converse(conv, call, 'theek hu', config, o);
    const r = await converse(conv, call, 'ab jeene ka mann nahi karta', config, o);
    expect(r.source).toBe('template');
    expect(r.reply).not.toContain('तीन शब्द');
    expect(conv.plan.game!.step).toBe('stopped');
  });
});
