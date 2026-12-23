import { newCall, type Llm } from '../../agent/turn';
import { emptyBook } from '../../memory/memories';
import { compileProfile } from '../../profile/compile';
import { converse, newConversation } from '../conversation';
import { asksIfTaken, medicineAnswer, NO_RECORD } from '../medicine-check';

const meds = [
  { name: 'Amlo 5', times: ['09:00', '21:00'] },
  { name: 'Metformin', times: ['14:30'] },
];
const at = (hm: string) => new Date(`2026-12-23T${hm}:00`);

describe('did I take my medicine?', () => {
  it.each([
    'maine dawai li thi kya',
    'Kya maine aaj ki goli kha li?',
    'मैंने दवा ली या नहीं, याद नहीं',
    'dawaai le li ki nahi pata nahi',
    'Did I take my medicine today?',
    'have i taken my tablets',
    'मैंने दवा ली थी या नहीं?',
    'ji maine goli li thi kya?',
  ])('hears the question in "%s"', (text) => expect(asksIfTaken(text)).toBe(true));

  it.each([
    'maine dawai le li', // telling, not asking: the model logs it
    'kya mai ek aur goli le lu?', // should I take one more: a medical question for the safety rules
    'dawai chhod du kya',
    'aaj park gayi thi kya baat hai',
    'should I take another tablet?',
  ])('leaves "%s" alone', (text) => expect(asksIfTaken(text)).toBe(false));

  it('says what the log shows, and to check before taking any again', () => {
    const log = [{ slot: '2026-12-23T09:00', outcome: 'taken' as const }];
    expect(medicineAnswer(meds, log, [], at('15:00'))).toBe(
      'सुबह 9 बजे वाली Amlo 5 आपने ले ली थी। दोपहर 2:30 बजे वाली Metformin का आज कोई हिसाब मेरे पास नहीं है। दोबारा लेने से पहले दवा का डिब्बा देख लीजिए, या परिवार से पूछ लीजिए। अगली दवा Amlo 5, रात 9 बजे है; तब घंटी बजेगी।',
    );
  });

  it('counts a dose they said they took earlier in the call', () => {
    expect(medicineAnswer(meds, [], ['metformin', 'amlo 5'], at('15:00'))).toBe(
      'सुबह 9 बजे वाली Amlo 5 आपने ले ली थी। दोपहर 2:30 बजे वाली Metformin आपने ले ली थी। अगली दवा Amlo 5, रात 9 बजे है; तब घंटी बजेगी।',
    );
  });

  it('"I took it" counts for the latest dose only, not the morning one too', () => {
    const twice = [{ name: 'Amlo 5', times: ['09:00', '13:00'] }];
    expect(medicineAnswer(twice, [], ['amlo 5'], at('15:00'))).toBe(
      'दोपहर 1 बजे वाली Amlo 5 आपने ले ली थी। सुबह 9 बजे वाली Amlo 5 का आज कोई हिसाब मेरे पास नहीं है। दोबारा लेने से पहले दवा का डिब्बा देख लीजिए, या परिवार से पूछ लीजिए।',
    );
  });

  it('before the first dose, and with no medicines on record', () => {
    expect(medicineAnswer(meds, [], [], at('07:00'))).toBe('आज अभी तक किसी दवा का समय नहीं हुआ है। अगली दवा Amlo 5, सुबह 9 बजे है; तब घंटी बजेगी।');
    expect(medicineAnswer([], [], [], at('10:00'))).toBe(NO_RECORD);
  });

  it('sums up a long list', () => {
    const many = ['A', 'B', 'C', 'D'].map((name, i) => ({ name, times: [`0${6 + i}:00`] }));
    const log = [{ slot: '2026-12-23T06:00', outcome: 'taken' as const }];
    expect(medicineAnswer(many, log, [], at('12:00'))).toBe(
      'आज की 4 में से 1 दवाएँ आपने ले ली हैं। B और C का आज कोई हिसाब मेरे पास नहीं है। दोबारा लेने से पहले दवा का डिब्बा देख लीजिए, या परिवार से पूछ लीजिए।',
    );
  });
});

describe('in a call', () => {
  const config = compileProfile({ elder: { name: 'Kamla Devi', addressAs: 'Amma' }, medicines: meds });
  const llm: Llm = jest.fn(async () => JSON.stringify({ risk: 'none', reply: 'अच्छा जी।', cited_memory_ids: [], tools: [], end_call: false }));

  it('answers from the log without asking the model', async () => {
    const log = [{ slot: '2026-12-23T09:00', outcome: 'taken' as const }];
    const conv = newConversation({ config, book: emptyBook(), log, notes: [], now: at('10:00') });
    const call = newCall();
    const r = await converse(conv, call, 'maine subah ki dawai li thi kya?', config, { partOfDay: 'morning', minutesLeft: 4, llm, now: at('10:00') });
    expect(r.source).toBe('app');
    expect(r.reply).toContain('सुबह 9 बजे वाली Amlo 5 आपने ले ली थी।');
    expect(llm).not.toHaveBeenCalled();
    expect(call.history.map((m) => m.role)).toEqual(['user', 'assistant']);
  });

  it('"या नहीं" in the question does not send it to the model', async () => {
    const conv = newConversation({ config, book: emptyBook(), log: [], notes: [], now: at('10:00') });
    const r = await converse(conv, newCall(), 'मैंने दवा ली थी या नहीं?', config, { partOfDay: 'morning', minutesLeft: 4, llm, now: at('10:00') });
    expect(r.source).toBe('app');
  });

  it('a crisis that mentions medicine still goes to the safety script', async () => {
    const conv = newConversation({ config, book: emptyBook(), log: [], notes: [], now: at('10:00') });
    const r = await converse(conv, newCall(), 'saari goli ek saath kha li kya farak padta hai, jeena nahi chahti', config, { partOfDay: 'morning', minutesLeft: 4, llm, now: at('10:00') });
    expect(r.source).toBe('template');
  });
});
