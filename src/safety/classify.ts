import { lexicon, signalKinds, type SignalKind } from './lexicon';
import { normalize, phrases } from './text';

export type Signals = Set<SignalKind>;

// "chashma gir gaya" (the glasses fell) is not a fall, unless the person also says they fell.
const objectFell = phrases(
  `(chashma|chasma|phone|mobile|glass|gilas|bartan|dant|daant|chabi|chaabi|remote|kapde|cheez|saman|samaan|patta|ghadi|purse|batua|paise|kitab|tv|ball)( bhi)? (haath se )?(gir|fisal)`,
  '(चश्मा|फोन|गिलास|बर्तन|दांत|चाबी|रिमोट|कपड़े|सामान|घड़ी|पैसे)( भी)? (हाथ से )?(गिर|फिसल)',
);
const selfFell = phrases(
  `(main|mujhe|hum|i) .{0,25}(gir|fisal|fell|slipped)`,
  `(gir|fisal) (gayi|gaya|padi|pada) (thi|tha|hu)`,
  '(मैं|मुझे) .{0,25}(गिर|फिसल)',
);
// A film, serial or news story told third-hand gets the gentle check, never a critical alert.
const story = phrases(
  `(film|movie|picture|serial|tv|news|khabar|kahani|natak|samachar|akhbar|story)`,
  '(फिल्म|सीरियल|खबर|कहानी|नाटक|समाचार|अखबार)',
);
const firstPerson = phrases(`(main|mujhe|maine|mera|meri|mere|apni|apna|khud|hum|humne|i|my|myself)`, '(मैं|मुझे|मैंने|मेरा|मेरी|अपनी|खुद)');

/** L1: which safety and intent signals appear in one transcribed turn. */
export function classify(transcript: string): Signals {
  const text = normalize(transcript);
  const found: Signals = new Set();
  if (!text) return found;
  for (const kind of signalKinds) {
    if (lexicon[kind].test(text)) found.add(kind);
  }
  if (found.has('fall') && objectFell.test(text) && !selfFell.test(text)) found.delete('fall');
  if (found.has('crisis_active') && story.test(text) && !firstPerson.test(text)) {
    found.delete('crisis_active');
    found.add('crisis_passive');
  }
  return found;
}
