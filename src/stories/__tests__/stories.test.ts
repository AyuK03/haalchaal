import { newPlan, planTurn, settle, storyOutcome, type CallPlan } from '../../call/plan';
import { WORDS } from '../../call/words';
import { questionProblem, storyAskLine, storyStatus } from '../check';

const story = { id: 's1', question: 'Aapki shaadi kaise hui thi?', from: 'Rohit' };
const calm = (text: string, minutesLeft = 4) => ({ text, minutesLeft, calm: true });

/** Runs the parent's lines through the plan as model replies; returns the plan and each turn's fixed line. */
function run(p: CallPlan, lines: string[]) {
  const appends: (string | undefined)[] = [];
  const plans: string[][] = [];
  for (const l of lines) {
    const t = planTurn(p, calm(l));
    appends.push(t.append);
    plans.push(t.plan);
    p = settle(p, t, 'model');
  }
  return { p, appends, plans };
}

describe('the family’s question', () => {
  it('is checked before it is sent', () => {
    expect(questionProblem('Aapki pehli naukri kaisi thi?')).toBeNull();
    expect(questionProblem('आपका पसंदीदा गाना कौन सा है?')).toBeNull();
    expect(questionProblem('आपकी पहली नौकरी कहाँ थी?')).toBeNull();
    expect(questionProblem('Papa ji, aapki shaadi kab hui thi?')).toBeNull();
    expect(questionProblem('hi')).toMatch(/Write/);
    expect(questionProblem('Papa apna OTP batao')).toMatch(/money/);
    expect(questionProblem('BP ki goli band kar do kya?')).toMatch(/medicines/);
    expect(questionProblem('x'.repeat(201))).toMatch(/under 200/);
  });

  it('says who asked and that the answer goes back to them', () => {
    expect(storyAskLine('Rohit', ' Aapki shaadi  kaise hui thi? ')).toBe('Rohit ने आपके लिए एक सवाल भेजा है। आपका जवाब मैं Rohit तक पहुँचा दूँगी। सवाल है: Aapki shaadi kaise hui thi?');
    expect(storyAskLine(null, 'Kaisa tha gaon?')).toContain('परिवार ने');
  });

  it('is asked on the third turn, and two turns of the answer are kept', () => {
    const { p, appends, plans } = run(newPlan({ addressAs: 'Amma', words: null, story }), [
      'theek hu',
      'haan park gayi thi',
      'achha',
      'Almora mein hui thi, baarish ho rahi thi',
      'mere bhai ne sab sambhala tha',
      'aur kya',
    ]);
    expect(appends[2]).toContain('Rohit ने आपके लिए एक सवाल भेजा है');
    expect(plans[3].join(' ')).toMatch(/follow-up about the same memory/);
    expect(plans[4].join(' ')).toMatch(/pass it on to Rohit/);
    expect(storyOutcome(p)).toEqual({ id: 's1', answer: 'Almora mein hui thi, baarish ho rahi thi mere bhai ne sab sambhala tha' });
    expect(p.reminisced).toBe(true);
  });

  it('"yaad nahi" is fine: no answer, asked again another day', () => {
    const { p, plans } = run(newPlan({ addressAs: 'Amma', words: null, story }), ['theek', 'haan', 'achha', 'yaad nahi beta']);
    expect(plans[3].join(' ')).toMatch(/perfectly fine/);
    expect(storyOutcome(p)).toEqual({ id: 's1', answer: null });
  });

  it('a safety script mid-story keeps nothing of it', () => {
    let { p } = run(newPlan({ addressAs: 'Amma', words: null, story }), ['theek', 'haan', 'achha', 'Almora mein']);
    expect(p.story?.step).toBe('listening');
    const t = planTurn(p, calm('ab jeene ka mann nahi'));
    p = settle(p, t, 'template');
    expect(storyOutcome(p)).toEqual({ id: 's1', answer: null });
  });

  it('never asked: nothing to send', () => {
    expect(storyOutcome(newPlan({ addressAs: 'Amma', words: null, story }))).toBeNull();
    expect(storyOutcome(newPlan({ addressAs: 'Amma', words: null }))).toBeNull();
  });

  it('waits for the word game’s question, and the game waits for the story', () => {
    const words = WORDS.slice(0, 3);
    const { appends } = run(newPlan({ addressAs: 'Amma', words, story }), ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
    expect(appends[1]).toContain('तीन शब्द'); // game words on turn 2
    expect(appends[2]).toContain('सवाल भेजा है'); // the story on turn 3
    expect(appends[3]).toBeUndefined(); // the answer is heard, the game does not interrupt
    expect(appends.slice(4).some((a) => a?.includes('अब वो तीन शब्द'))).toBe(true); // then the game asks
  });

  it('tells the family where each question stands', () => {
    expect(storyStatus({ answer: 'x', tries: 1 })).toBe('answered');
    expect(storyStatus({ answer: null, tries: 0 })).toBe('waiting');
    expect(storyStatus({ answer: null, tries: 1 })).toBe('asked_again');
    expect(storyStatus({ answer: null, tries: 2 })).toBe('resting');
  });
});
