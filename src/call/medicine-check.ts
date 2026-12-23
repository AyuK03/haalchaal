import type { AgentConfig } from '../profile/compile';
import { display } from '../ui/time';
import type { ReminderOutcome } from './medicines';
import { localDate, norm, tokens } from './plan';

// "मैंने दवा ली थी क्या?": someone with memory loss may take a dose twice, or not at
// all. Code answers from the phone's reminder log, never the model, and never tells
// them to take a dose: only what the log says, and to check the box or the family.

type Medicine = AgentConfig['medicines'][number];

const MEDICINE = new Set(
  ['dawai', 'dawa', 'dava', 'davai', 'dwai', 'dawaiyan', 'goli', 'goliyan', 'tablet', 'tablets', 'medicine', 'medicines', 'pill', 'pills', 'दवा', 'दवाई', 'दवाइयां', 'दवाएं', 'गोली', 'गोलियां', 'टैबलेट', 'मेडिसिन'].map(norm),
);
// Past tense only: "le lu?" (should I take it?) is a medical question and goes to the safety rules.
const TAKEN = new Set(['li', 'liya', 'lia', 'leli', 'khayi', 'khai', 'ली', 'लिया', 'लेली', 'खाई', 'खायी'].map(norm));
const UNSURE = ['kya', 'ki nahi', 'ki nahin', 'ki nhi', 'ya nahi', 'ya nahin', 'ya nhi', 'yaad nahi', 'pata nahi', 'pta nahi', 'क्या', 'कि नहीं', 'या नहीं', 'याद नहीं', 'पता नहीं'].map(norm);
const ENGLISH = /\b(did|have) i\b.{0,25}\b(take|taken|took|had)\b/;

/** Asking whether they already took their medicine, in Hindi, Hinglish or English. */
export function asksIfTaken(text: string): boolean {
  const t = tokens(text);
  if (!t.some((w) => MEDICINE.has(w))) return false;
  const n = ` ${t.join(' ')} `;
  if (ENGLISH.test(n)) return true;
  return t.some((w) => TAKEN.has(w)) && (text.includes('?') || UNSURE.some((u) => n.includes(` ${u} `)));
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const at = (t: string) => {
  const d = display(t);
  return `${d.hi} ${d.clock.replace(/:00$/, '')} बजे`;
};

const CHECK = 'दोबारा लेने से पहले दवा का डिब्बा देख लीजिए, या परिवार से पूछ लीजिए।';
export const NO_RECORD = `मेरे पास आज की दवाओं का कोई हिसाब नहीं है। ${CHECK}`;
const MAX_LISTED = 3;

/**
 * What the log says about today's doses. `takenInCall` are medicines the parent said
 * they took earlier in this call. Speaks of the reminder time, not the minute of taking.
 */
export function medicineAnswer(medicines: Medicine[], log: ReminderOutcome[], takenInCall: string[], now: Date): string {
  const date = localDate(now);
  const time = hhmm(now);
  const taken = new Set(log.filter((e) => e.outcome === 'taken').map((e) => e.slot));
  const saidTaken = new Set(takenInCall.map((n) => n.toLowerCase()));
  // "I took it" in the call covers that medicine's latest dose so far, never a later or an earlier one.
  const latestDue = (m: Medicine) => [...m.times].filter((t) => t <= time).sort().at(-1);
  const doses = medicines
    .flatMap((m) =>
      [...new Set(m.times)].map((t) => ({ name: m.name, t, done: taken.has(`${date}T${t}`) || (saidTaken.has(m.name.toLowerCase()) && t === latestDue(m)) })),
    )
    .sort((a, b) => a.t.localeCompare(b.t));
  if (!doses.length) return NO_RECORD;

  const past = doses.filter((d) => d.t <= time);
  const next = doses.find((d) => d.t > time);
  const upcoming = next ? `अगली दवा ${next.name}, ${at(next.t)} है; तब घंटी बजेगी।` : '';
  if (!past.length) return `आज अभी तक किसी दवा का समय नहीं हुआ है। ${upcoming}`.trim();

  const done = past.filter((d) => d.done);
  const open = past.filter((d) => !d.done);
  const lines: string[] = [];
  if (past.length > MAX_LISTED) {
    lines.push(`आज की ${past.length} में से ${done.length} दवाएँ आपने ले ली हैं।`);
    if (open.length) lines.push(`${open.slice(0, 2).map((d) => d.name).join(' और ')} का आज कोई हिसाब मेरे पास नहीं है।`);
  } else {
    for (const d of done) lines.push(`${at(d.t)} वाली ${d.name} आपने ले ली थी।`);
    for (const d of open) lines.push(`${at(d.t)} वाली ${d.name} का आज कोई हिसाब मेरे पास नहीं है।`);
  }
  if (open.length) lines.push(CHECK);
  if (upcoming) lines.push(upcoming);
  return lines.join(' ');
}
