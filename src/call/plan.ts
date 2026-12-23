import type { AgentConfig } from '../profile/compile';
import { MAX_ANSWER, storyAskLine } from '../stories/check';
import { partOfDay } from '../ui/time';
import { NAMING_MORE, namedItems, namingIntro, type Category } from './fluency';
import { WORDS, type Word } from './words';

// What code (not the model) decides about one call, turn by turn: a warm follow-up
// from an earlier call, the gentle word-recall game, one question about the past,
// and an orientation cue in the greeting. The model only phrases its own reply;
// the game's lines are fixed and its score is counted here. Pure, so it is tested.

const WEEKDAYS = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];

/** The same parts of the day as the home screen and the widget (src/ui/time.ts): रात from 8 pm to 5 am. */
export const partOfDayHi = (h: number) => partOfDay(`${String(h).padStart(2, '0')}:00`).hi;

/** "आज सोमवार की सुबह है।": the day and time, said naturally, help someone whose sense of time slips. */
export const orientation = (now: Date) => `आज ${WEEKDAYS[now.getDay()]} की ${partOfDayHi(now.getHours())} है।`;

export const dayQuestion = (now: Date) => (now.getHours() < 12 ? 'आपकी सुबह कैसी चल रही है?' : 'आज दिन कैसा रहा?');

export const greetingLine = (addressAs: string, now: Date) => `नमस्ते ${addressAs}! ${orientation(now)} ${dayQuestion(now)}`;

/** The parent's local date, "YYYY-MM-DD". */
export const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

// --- The word-recall game -------------------------------------------------

const REPEAT_DAYS = 14;

/** Three words from three different groups, none used in the last two weeks (when the list allows). */
export function pickWords(recent: { hi: string; date: string }[], today: string, rand: () => number = Math.random): Word[] {
  const usedWithin = (days: number) => new Set(recent.filter((r) => daysBetween(r.date, today) < days).map((r) => r.hi));
  const choose = (pool: Word[]) => {
    const picked: Word[] = [];
    const shuffled = pool.map((w) => ({ w, k: rand() })).sort((a, b) => a.k - b.k).map((x) => x.w);
    for (const w of shuffled) if (picked.length < 3 && !picked.some((p) => p.group === w.group)) picked.push(w);
    return picked;
  };
  for (const days of [REPEAT_DAYS, 7, 0]) {
    const used = usedWithin(days);
    const picked = choose(WORDS.filter((w) => !used.has(w.hi)));
    if (picked.length === 3) return picked;
  }
  return choose(WORDS);
}

// Nukta and chandrabindu dropped, Roman doubled letters collapsed: "ghadi" = "घडी" = "घड़ी", "aam" = "am".
export const norm = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/\u093C/g, '')
    .replace(/\u0901/g, '\u0902')
    .replace(/([a-z])\1+/g, '$1');

export const tokens = (s: string) => norm(s).split(/[^a-z\u0900-\u0963\u0966-\u097F]+/).filter(Boolean);

/** The game words (in Devanagari) the parent said, in any spelling or in English. */
export function recalledWords(text: string, words: Word[]): string[] {
  const said = tokens(text);
  return words
    .filter((w) => [w.hi, ...w.variants].map(norm).some((v) => said.some((t) => t === v || (v.length >= 4 && t.startsWith(v)))))
    .map((w) => w.hi);
}

const DECLINE = /(nahi|nahin|nhi|na) khel|reh?ne d|rah?ne d|chod|bad me|man nahi|skip|नहीं खेल|नही खेल|रहने द|छोड|बाद में|मन नहीं/;
const NO_STORY = /(nahi|nahin|nhi) bata|yad nahi|pata nahi|bhul gay|reh?ne d|rah?ne d|bad me|man nahi|नहीं बता|याद नहीं|पता नहीं|भूल गय|रहने द|बाद में|मन नहीं/;

/** "yaad nahi", "nahi batana", "baad me": no story today, and that is fine. */
export const noStory = (text: string) => NO_STORY.test(norm(text));

/** "nahi khelna", "rehne do", "baad me": they would rather not play now. */
export const declines = (text: string) => DECLINE.test(norm(text));

export const introLine = (words: Word[]) =>
  `चलिए, एक छोटा सा खेल खेलते हैं। आज के तीन शब्द याद रखिएगा: ${words.map((w) => w.hi).join(', ')}। बाद में पूछूँगी।`;
export const askLine = (addressAs: string) => `अच्छा ${addressAs}, अब वो तीन शब्द बताइए जो मैंने याद रखने को कहे थे। जितने याद हों, उतने ही बहुत हैं।`;
export const hintLine = (w: Word) => `कोई बात नहीं, एक छोटा सा इशारा: ${w.hint}। सोचिए, कौन सा शब्द था?`;

export type GameStep = 'ready' | 'introduced' | 'asked' | 'hinted' | 'done' | 'declined' | 'stopped';
export type Game = { words: Word[]; step: GameStep; introTurn: number; recalled: string[] };

/** The naming game (src/call/fluency.ts): one kind of thing, up to two turns of naming. */
export type Naming = { category: Category; step: 'ready' | 'asked' | 'more' | 'done' | 'declined' | 'stopped'; named: string[] };

/** A question the family sent ("Ask Papa"), asked once in this call; the answer is their own words. */
export type StoryStep = {
  id: string;
  question: string;
  from: string | null;
  step: 'ready' | 'asked' | 'listening' | 'done' | 'declined' | 'stopped';
  answer: string[];
};

// --- The call plan -------------------------------------------------------------

export type CallPlan = {
  addressAs: string;
  /** Parent turns so far. */
  turn: number;
  /** A memory id to follow up on in Saathi's first reply. */
  followUp?: string;
  /** One topic for a question about the past, from the profile. */
  reminiscence?: string;
  reminisced: boolean;
  game: Game | null;
  naming: Naming | null;
  story: StoryStep | null;
};

export type TurnPlan = {
  next: CallPlan;
  /** Instructions for the model's reply this turn. */
  plan: string[];
  /** Harsh words ("galat", "wrong") are rejected in this reply. */
  gentle: boolean;
  /** A fixed line the app says right after the model's reply. */
  append?: string;
};

const INTRO_TURN = 2; // after the opening chat has settled
const LAST_INTRO_TURN = 4; // later than this, the call is too far along to start the game

const NO_QUESTION = (what: string) => `In this reply, respond to what they said in one short, warm sentence and ask NO question: the app ${what} right after your reply.`;
const KIND = 'Never say wrong, galat, incorrect or "no" about their answers; every try deserves warm praise.';

/** Safe to put inside the prompt: family-written words, no markup, short. */
const clean = (s: string) => s.replace(/[<>"\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

export function reminiscenceTopic(c: Pick<AgentConfig, 'hometown' | 'interests' | 'people'>, dayNumber: number): string | undefined {
  const topics = [
    ...(c.hometown ? [`their hometown, ${clean(c.hometown)}`] : []),
    ...c.interests.filter((i) => i.trim()).map((i) => `their love of ${clean(i)}`),
    ...c.people.map((p) => `${clean(p.name)}${p.relation ? ` (${clean(p.relation)})` : ''}`),
  ];
  return topics.length ? topics[dayNumber % topics.length] : undefined;
}

export function newPlan(o: {
  addressAs: string;
  followUp?: string;
  reminiscence?: string;
  words: Word[] | null;
  naming?: Category | null;
  story?: { id: string; question: string; from: string | null } | null;
}): CallPlan {
  return {
    addressAs: o.addressAs,
    turn: 0,
    followUp: o.followUp,
    reminiscence: o.reminiscence,
    reminisced: false,
    game: o.words ? { words: o.words, step: 'ready', introTurn: 0, recalled: [] } : null,
    naming: o.naming ? { category: o.naming, step: 'ready', named: [] } : null,
    story: o.story ? { ...o.story, step: 'ready', answer: [] } : null,
  };
}

const STORY_TURN = 3; // after the opening chat, like the question about the past it replaces
const storyBusy = (s: StoryStep | null) => s?.step === 'asked' || s?.step === 'listening';
const ENOUGH_NAMES = 8; // named this many at once: no need to ask for more

/**
 * The plan for the reply to the parent's next message. `calm` is false when they
 * sound low or a safety script ran recently: no game steps start then, and a game
 * in progress stops without a score.
 */
export function planTurn(p: CallPlan, input: { text: string; minutesLeft: number; calm: boolean }): TurnPlan {
  const turn = p.turn + 1;
  const plan: string[] = [];
  let game = p.game;
  let append: string | undefined;
  let gentle = false;

  if (turn === 1 && p.followUp) {
    plan.push(
      `In this reply, after responding to what they said, warmly ask how things are now about memory [${p.followUp}] (for example: "कल आपने घुटने के दर्द की बात की थी, अब कैसा है?") and put "${p.followUp}" in cited_memory_ids.`,
    );
  }

  if (game) {
    const words = game.words;
    switch (game.step) {
      case 'ready':
        if (turn > LAST_INTRO_TURN || input.minutesLeft <= 2) game = { ...game, step: 'stopped' };
        else if (turn >= INTRO_TURN && input.calm && !storyBusy(p.story)) {
          game = { ...game, step: 'introduced', introTurn: turn };
          append = introLine(words);
          plan.push(NO_QUESTION('starts a short word game'));
        }
        break;
      case 'introduced': {
        const since = turn - game.introTurn;
        if (since >= 2 && (input.minutesLeft <= 2 || since >= 4) && input.calm && !storyBusy(p.story)) {
          game = { ...game, step: 'asked' };
          append = askLine(p.addressAs);
          plan.push(NO_QUESTION('asks them for the three words'));
        } else {
          plan.push('A word game is running: never repeat or mention its three words, and do not say goodbye yet; the app asks for them later.');
        }
        break;
      }
      case 'asked':
      case 'hinted': {
        if (!input.calm) {
          game = { ...game, step: 'stopped' };
          break;
        }
        gentle = true;
        const got = [...new Set([...game.recalled, ...recalledWords(input.text, words)])];
        const missing = words.filter((w) => !got.includes(w.hi));
        if (game.step === 'asked' && !got.length && declines(input.text)) {
          game = { ...game, step: 'declined' };
          plan.push('They would rather not play the word game now. Say warmly that it is perfectly fine, and move on to something else.');
        } else if (!missing.length) {
          game = { ...game, step: 'done', recalled: got };
          plan.push(`They remembered all three words (${got.join(', ')})! Praise them warmly, then move on.`);
        } else if (game.step === 'asked') {
          game = { ...game, step: 'hinted', recalled: got };
          append = hintLine(missing[0]);
          plan.push(
            `They remembered ${got.length} of the three words${got.length ? ` (${got.join(', ')})` : ''}. Praise the effort warmly in one short sentence. Do not name the missing words and ask NO question: the app gives one gentle hint right after your reply.`,
          );
        } else {
          // After the one hint the game ends, whatever they said: no second round of pressure.
          game = { ...game, step: 'done', recalled: got };
          plan.push(
            `Word game over: they remembered ${got.length} of 3. Praise the effort warmly. Kindly share the word${missing.length > 1 ? 's' : ''} they did not recall (${missing.map((w) => w.hi).join(', ')}) as a friendly reminder, never as a mistake. Then move on.`,
          );
        }
        plan.push(KIND);
        break;
      }
    }
  }

  let naming = p.naming;
  if (naming) {
    const kind = naming.category.en;
    switch (naming.step) {
      case 'ready':
        if (turn > LAST_INTRO_TURN || input.minutesLeft <= 2) naming = { ...naming, step: 'stopped' };
        else if (!append && turn >= INTRO_TURN && input.calm && !storyBusy(p.story)) {
          naming = { ...naming, step: 'asked' };
          append = namingIntro(naming.category);
          plan.push(NO_QUESTION('starts a short naming game'));
        }
        break;
      case 'asked':
      case 'more': {
        if (!input.calm) {
          naming = { ...naming, step: 'stopped' };
          break;
        }
        gentle = true;
        const named = [...new Set([...naming.named, ...namedItems(input.text, naming.category)])];
        if (naming.step === 'asked' && !named.length && declines(input.text)) {
          naming = { ...naming, step: 'declined' };
          plan.push('They would rather not play the naming game now. Say warmly that it is perfectly fine, and move on to something else.');
        } else if (naming.step === 'asked' && named.length < ENOUGH_NAMES) {
          naming = { ...naming, step: 'more', named };
          append = NAMING_MORE;
          plan.push(`They named ${named.length} ${kind} so far${named.length ? ` (${named.join(', ')})` : ''}. Praise them warmly in one short sentence and ask NO question: the app asks for more right after your reply.`);
        } else {
          naming = { ...naming, step: 'done', named };
          plan.push(`Naming game over: they named ${named.length} ${kind}${named.length ? ` (${named.join(', ')})` : ''}. Praise them warmly, then move on.`);
        }
        plan.push(KIND);
        break;
      }
    }
  }

  let reminisced = p.reminisced;
  let story = p.story;
  const gameAsking = game?.step === 'asked' || game?.step === 'hinted' || naming?.step === 'asked' || naming?.step === 'more';
  if (story) {
    const from = story.from ? clean(story.from) : 'the family';
    switch (story.step) {
      case 'ready':
        if (!append && !gameAsking && turn >= STORY_TURN && input.calm && input.minutesLeft > 1) {
          story = { ...story, step: 'asked' };
          append = storyAskLine(story.from, story.question);
          plan.push(NO_QUESTION('asks them a question their family sent'));
          reminisced = true; // that is this call's question about the past
        }
        break;
      case 'asked':
        if (!input.calm) story = { ...story, step: 'stopped' };
        else if (noStory(input.text)) {
          story = { ...story, step: 'declined' };
          plan.push(`They would rather not answer ${from}'s question now, or do not remember. Say warmly that it is perfectly fine and that memories often come back another day; then move on.`);
        } else {
          story = { ...story, step: 'listening', answer: [input.text] };
          plan.push(
            `They are answering ${from}'s question about their life. Listen warmly: reflect one detail they shared and ask ONE gentle follow-up about the same memory (who was there, how it felt). Stay on this memory; do not say goodbye.`,
          );
        }
        break;
      case 'listening':
        // A sad memory is still their story: keep what they said, and let the low-mood care take over.
        story = { ...story, step: 'done', answer: [...story.answer, input.text] };
        if (input.calm) plan.push(`Thank them warmly for sharing this memory and say you will pass it on to ${from}. Then move on.`);
        break;
    }
  }
  if (!append && !reminisced && turn >= 3 && p.reminiscence && input.calm) {
    plan.push(`In this reply, after responding to what they said, ask one warm question about a happy memory from the past connected to ${p.reminiscence}. Only one question.`);
    reminisced = true;
  }

  return { next: { ...p, turn, game, naming, reminisced, story }, plan, gentle, append };
}

/**
 * What the plan becomes once the turn is answered. Only a model reply carries the plan's
 * step; a safety script stops the game (no score), and a fallback line tries the step again.
 */
export function settle(p: CallPlan, t: TurnPlan, source: 'model' | 'template' | 'fallback' | 'app'): CallPlan {
  if (source === 'model') return t.next;
  const turn = p.turn + 1;
  if (source === 'fallback' || source === 'app') return { ...p, turn };
  const g = p.game;
  const running = g && g.step !== 'done' && g.step !== 'declined';
  // A safety script mid-story: nothing said in it goes into the family's story book.
  const story = p.story && storyBusy(p.story) ? { ...p.story, step: 'stopped' as const, answer: [] } : p.story;
  const n = p.naming;
  const naming = n && (n.step === 'ready' || n.step === 'asked' || n.step === 'more') ? { ...n, step: 'stopped' as const } : n;
  return { ...p, turn, game: running ? { ...g, step: 'stopped' } : g, naming, story };
}

/** What to send for the family's question after the call: null if it was never asked; answer null if not answered. */
export function storyOutcome(p: CallPlan): { id: string; answer: string | null } | null {
  const s = p.story;
  if (!s || s.step === 'ready') return null;
  const words = s.answer.join(' ').replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER);
  return { id: s.id, answer: words || null };
}

/** How many different things they named; null when the naming game was not played to the end. */
export const fluencyScore = (p: CallPlan): number | null => (p.naming?.step === 'done' ? p.naming.named.length : null);

/** How many of the 3 words they recalled; null when the game was not played to the end. */
export const recallScore = (p: CallPlan): number | null => (p.game?.step === 'done' ? p.game.recalled.length : null);

/** The words actually said to the parent today, so they are not used again for two weeks. */
export const wordsUsed = (p: CallPlan): string[] =>
  p.game && p.game.step !== 'ready' && !(p.game.step === 'stopped' && p.game.introTurn === 0) ? p.game.words.map((w) => w.hi) : [];
