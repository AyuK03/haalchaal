import type { AgentConfig } from '../profile/compile';
import { WORDS, type Word } from './words';

// What code (not the model) decides about one call, turn by turn: a warm follow-up
// from an earlier call, the gentle word-recall game, one question about the past,
// and an orientation cue in the greeting. The model only phrases its own reply;
// the game's lines are fixed and its score is counted here. Pure, so it is tested.

const WEEKDAYS = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];

export const partOfDayHi = (h: number) => (h < 12 ? 'सुबह' : h < 17 ? 'दोपहर' : h < 21 ? 'शाम' : 'रात');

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
const norm = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/\u093C/g, '')
    .replace(/\u0901/g, '\u0902')
    .replace(/([a-z])\1+/g, '$1');

const tokens = (s: string) => norm(s).split(/[^a-z\u0900-\u0963\u0966-\u097F]+/).filter(Boolean);

/** The game words (in Devanagari) the parent said, in any spelling or in English. */
export function recalledWords(text: string, words: Word[]): string[] {
  const said = tokens(text);
  return words
    .filter((w) => [w.hi, ...w.variants].map(norm).some((v) => said.some((t) => t === v || (v.length >= 4 && t.startsWith(v)))))
    .map((w) => w.hi);
}

const DECLINE = /(nahi|nahin|nhi|na) khel|reh?ne d|rah?ne d|chod|bad me|man nahi|skip|नहीं खेल|नही खेल|रहने द|छोड|बाद में|मन नहीं/;

/** "nahi khelna", "rehne do", "baad me": they would rather not play now. */
export const declines = (text: string) => DECLINE.test(norm(text));

export const introLine = (words: Word[]) =>
  `चलिए, एक छोटा सा खेल खेलते हैं। आज के तीन शब्द याद रखिएगा: ${words.map((w) => w.hi).join(', ')}। बाद में पूछूँगी।`;
export const askLine = (addressAs: string) => `अच्छा ${addressAs}, अब वो तीन शब्द बताइए जो मैंने याद रखने को कहे थे। जितने याद हों, उतने ही बहुत हैं।`;
export const hintLine = (w: Word) => `कोई बात नहीं, एक छोटा सा इशारा: ${w.hint}। सोचिए, कौन सा शब्द था?`;

export type GameStep = 'ready' | 'introduced' | 'asked' | 'hinted' | 'done' | 'declined' | 'stopped';
export type Game = { words: Word[]; step: GameStep; introTurn: number; recalled: string[] };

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

export function newPlan(o: { addressAs: string; followUp?: string; reminiscence?: string; words: Word[] | null }): CallPlan {
  return {
    addressAs: o.addressAs,
    turn: 0,
    followUp: o.followUp,
    reminiscence: o.reminiscence,
    reminisced: false,
    game: o.words ? { words: o.words, step: 'ready', introTurn: 0, recalled: [] } : null,
  };
}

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
        else if (turn >= INTRO_TURN && input.calm) {
          game = { ...game, step: 'introduced', introTurn: turn };
          append = introLine(words);
          plan.push(NO_QUESTION('starts a short word game'));
        }
        break;
      case 'introduced': {
        const since = turn - game.introTurn;
        if (since >= 2 && (input.minutesLeft <= 2 || since >= 4) && input.calm) {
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

  let reminisced = p.reminisced;
  if (!append && !reminisced && turn >= 3 && p.reminiscence && input.calm) {
    plan.push(`In this reply, after responding to what they said, ask one warm question about a happy memory from the past connected to ${p.reminiscence}. Only one question.`);
    reminisced = true;
  }

  return { next: { ...p, turn, game, reminisced }, plan, gentle, append };
}

/**
 * What the plan becomes once the turn is answered. Only a model reply carries the plan's
 * step; a safety script stops the game (no score), and a fallback line tries the step again.
 */
export function settle(p: CallPlan, t: TurnPlan, source: 'model' | 'template' | 'fallback'): CallPlan {
  if (source === 'model') return t.next;
  const turn = p.turn + 1;
  if (source === 'fallback') return { ...p, turn };
  const g = p.game;
  const running = g && g.step !== 'done' && g.step !== 'declined';
  return { ...p, turn, game: running ? { ...g, step: 'stopped' } : g };
}

/** How many of the 3 words they recalled; null when the game was not played to the end. */
export const recallScore = (p: CallPlan): number | null => (p.game?.step === 'done' ? p.game.recalled.length : null);

/** The words actually said to the parent today, so they are not used again for two weeks. */
export const wordsUsed = (p: CallPlan): string[] =>
  p.game && p.game.step !== 'ready' && !(p.game.step === 'stopped' && p.game.introTurn === 0) ? p.game.words.map((w) => w.hi) : [];
