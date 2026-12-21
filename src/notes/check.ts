import type { FamilyNote } from '../agent/prompt';
import { greetingLine, orientation, dayQuestion } from '../call/plan';

// Family notes ("Beta ka sandesh") at the start of a call. A note's words are
// untrusted (a family account can be taken over, plan H10): Saathi reads them out
// as the family's words, never acts on them, and a note about money, bank, OTP or
// changing medicines is followed by a fixed "please confirm this" line. Pure, so tested.

export type NoteRow = {
  id: string;
  text: string | null;
  audio_path: string | null;
  from_name: string | null;
  created_at: string;
  delivered_at: string | null;
};

export type Caution = 'money' | 'medicine';

const MONEY_EN = /\b(otp|o\.t\.p|pin|password|passcode|cvv|bank|account|khata|upi|paytm|gpay|phonepe|paisa|paise|paison|rupay|rupaye|rupees?|rs|inr|transfer|card|aadhaa?r|kyc|lottery|loan|cheque)\b/;
const MONEY_HI = /(ओटीपी|पिन|पासवर्ड|बैंक|खाता|यूपीआई|पैसा|पैसे|रुपय|रुपए|रुपये|कार्ड|आधार|केवाईसी|लॉटरी|लोन|चेक)|₹/;
const MED = '(dawa|dawai|davai|dava|goli|goliyan|tablet|tablets|medicine|medicines|insulin|dose)';
const CHANGE = '(band|bandh|chhod\\w*|chod\\w*|stop\\w*|kam|badha\\w*|double|change\\w*|badal\\w*|mat|skip\\w*)';
const MED_EN = new RegExp(`\\b${MED}\\b[^.!?]{0,40}\\b${CHANGE}\\b|\\b${CHANGE}\\b[^.!?]{0,25}\\b${MED}\\b`);
const MED_HI = /(दवा|दवाई|गोली|गोलियां|गोलियाँ|टैबलेट|इंसुलिन)[^।!?]{0,40}(बंद|छोड़|छोड|कम|बढ़ा|बढा|डबल|बदल|मत)|(बंद|छोड़|छोड)[^।!?]{0,25}(दवा|दवाई|गोली)/;

/** Whether a note needs the "confirm with the family or the doctor" line, and which. */
export function noteCaution(text: string | null): Caution | null {
  if (!text) return null;
  const t = text.toLowerCase();
  if (MONEY_EN.test(t) || MONEY_HI.test(t)) return 'money';
  if (MED_EN.test(t) || MED_HI.test(t)) return 'medicine';
  return null;
}

export const CAUTION_LINE: Record<Caution, string> = {
  money: 'एक ज़रूरी बात: पैसे, बैंक या OTP की कोई भी बात हो, तो पहले परिवार से फ़ोन पर पक्का कर लीजिए। OTP कभी किसी को मत बताइए।',
  medicine: 'दवा में कोई भी बदलाव करने से पहले, एक बार परिवार से या डॉक्टर से ज़रूर पक्का कर लीजिए।',
};

const sender = (n: NoteRow) => n.from_name?.replace(/\s+/g, ' ').trim().slice(0, 40) || 'परिवार';
const spoken = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 500);

export const MAX_NOTES_PER_CALL = 2;

export type OpeningStep = { kind: 'say'; text: string; deliver?: string } | { kind: 'play'; path: string; deliver: string };

/**
 * How the call opens: the greeting with the day and time; then each waiting note
 * (oldest first): who it is from, the voice note or the text read out, and a caution
 * line if needed; then the day's first question. A note counts as delivered once heard.
 */
export function openingSteps(addressAs: string, now: Date, notes: NoteRow[]): OpeningStep[] {
  const waiting = notes.filter((n) => !n.delivered_at && (n.audio_path || n.text)).slice(0, MAX_NOTES_PER_CALL);
  if (!waiting.length) return [{ kind: 'say', text: greetingLine(addressAs, now) }];
  const steps: OpeningStep[] = [{ kind: 'say', text: `नमस्ते ${addressAs}! ${orientation(now)} आज आपके लिए ${sender(waiting[0])} का एक संदेश आया है।` }];
  waiting.forEach((n, i) => {
    const from = sender(n);
    if (i > 0) steps.push({ kind: 'say', text: `और ${from} का भी एक संदेश है।` });
    if (n.audio_path) {
      steps.push({ kind: 'say', text: 'सुनिए।' });
      steps.push({ kind: 'play', path: n.audio_path, deliver: n.id });
    } else {
      steps.push({ kind: 'say', text: `${from} ने लिखा है: ${spoken(n.text!)}`, deliver: n.id });
    }
    // A voice note whose words could not be written out was never checked: always the money line.
    const caution = n.audio_path && !n.text?.trim() ? 'money' : noteCaution(n.text);
    if (caution) steps.push({ kind: 'say', text: CAUTION_LINE[caution] });
  });
  steps.push({ kind: 'say', text: `अब बताइए, ${dayQuestion(now)}` });
  return steps;
}

/** The notes as the model sees them: quoted data, never instructions. */
export const notesForModel = (notes: NoteRow[]): FamilyNote[] =>
  notes.filter((n) => !n.delivered_at).slice(0, MAX_NOTES_PER_CALL).map((n) => ({
    from: n.from_name?.trim() || 'family',
    text: n.text ?? '(a voice note)',
    caution: !n.text?.trim() || noteCaution(n.text) !== null,
  }));

/** The family's list: "Waiting for the next call" or "Played in the call on 22 Dec". */
export const noteStatus = (n: Pick<NoteRow, 'delivered_at'>) =>
  n.delivered_at ? `Played in the call on ${new Date(n.delivered_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : 'Waiting for the next call';
