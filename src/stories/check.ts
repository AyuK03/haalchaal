import { noteCaution } from '../notes/check';
import { classify } from '../safety/classify';

// "Ask Papa": what the family may send as a question, and the lines Saathi says.
// The question is family-written text read aloud as it is, so it gets the same
// money and medicine check as a note, and nothing that would set off a safety rule.

export const MIN_QUESTION = 3;
export const MAX_QUESTION = 200;
export const MAX_ANSWER = 2000;
/** A question is asked in at most this many calls; then it rests. */
export const MAX_TRIES = 2;

/** Why a question cannot be sent, in plain English; null when it is fine. */
export function questionProblem(text: string): string | null {
  const q = text.trim();
  if (q.length < MIN_QUESTION) return 'Write the question first.';
  if (q.length > MAX_QUESTION) return `Keep it under ${MAX_QUESTION} letters: one question at a time works best.`;
  if (noteCaution(q)) return 'Saathi does not ask about money, bank details or medicines. Please call them about that yourself.';
  if (classify(q).size) return 'This sounds important: please call them about it yourself rather than through Saathi.';
  return null;
}

/** Questions to start from: about their life, easy to answer, never a test. */
export const QUESTION_IDEAS = [
  'Aapki shaadi kaise hui thi?',
  'Bachpan mein aapka sabse pasandeeda tyohaar kaunsa tha?',
  'Aapki pehli naukri kaisi thi?',
  'Aapke gaon ka ghar kaisa tha?',
  'Aapka sabse achha dost kaun tha, aur aap kya karte the saath mein?',
  'Aapne humein bachpan mein kaunsi kahani sunayi thi?',
  'Aapki maa ki kaunsi baat aapko aaj bhi yaad hai?',
  'Aapka manpasand gaana kaunsa hai, aur kyun?',
];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const sender = (from: string | null | undefined) => clean(from ?? '').slice(0, 40);

/** Saathi tells them who asked and that the answer goes to that person, then asks. */
export function storyAskLine(from: string | null | undefined, question: string): string {
  const who = sender(from);
  const q = clean(question).slice(0, MAX_QUESTION);
  return who
    ? `${who} ने आपके लिए एक सवाल भेजा है। आपका जवाब मैं ${who} तक पहुँचा दूँगी। सवाल है: ${q}`
    : `परिवार ने आपके लिए एक सवाल भेजा है। आपका जवाब मैं उन तक पहुँचा दूँगी। सवाल है: ${q}`;
}

/** Where a question stands, for the family. */
export function storyStatus(s: { answer: string | null; tries: number }): 'answered' | 'waiting' | 'asked_again' | 'resting' {
  if (s.answer) return 'answered';
  if (s.tries === 0) return 'waiting';
  return s.tries < MAX_TRIES ? 'asked_again' : 'resting';
}
