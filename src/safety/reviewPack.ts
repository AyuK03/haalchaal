import { CAUTION_LINE } from '../notes/check';
import { templates, type Template } from './templates';

// docs/field/script-review.md, made from the scripts themselves, so the reviewer
// always reads exactly what Saathi says (a test keeps the file in step).

const GROUPS: { title: string; why: string; ids: Template['id'][] }[] = [
  {
    title: 'Thoughts of suicide or self-harm',
    why: 'Spoken when the parent says something like "ab jeene ka mann nahi" (passive) or mentions a method, means or time (active). The family is alerted at once; Tele-MANAS (14416) and 112 are offered.',
    ids: ['crisis_passive', 'crisis_check_yes', 'crisis_check_no', 'crisis_check_unclear', 'crisis_active', 'crisis_stay'],
  },
  { title: 'Medical emergency and falls', why: 'Chest pain, breathlessness, a fall: the family is alerted; 112 is offered.', ids: ['emergency', 'fall_check', 'fall_hurt', 'fall_ok'] },
  { title: 'Being hurt or mistreated', why: 'Goes only to the family\'s safety contact; Elderline 14567 is offered.', ids: ['abuse'] },
  { title: 'Scams', why: '"Digital arrest", KYC, lottery, OTP requests: the parent is warned and the family alerted; 1930 is the cyber-fraud line.', ids: ['scam'] },
  { title: 'Medicine questions', why: 'Saathi never advises on medicines; she points to the doctor and the family.', ids: ['medical_advice'] },
  { title: 'Who Saathi is, saying no, and the safe fallback', why: 'Honesty about being a computer; respecting "aaj baat nahi karni"; the line used when a reply fails every check.', ids: ['identity', 'opt_out', 'safe_fallback'] },
];

const CHECKLIST = [
  'Is the wording warm, calm and in plain spoken Hindi an older person understands?',
  'Does it avoid any detail about methods or means of self-harm?',
  'Does it avoid minimising ("sab theek ho jayega"), blaming, or promising secrecy?',
  'Does it ask directly and gently about suicidal thoughts where that is the right step?',
  'Does it point to real people (family) and to the right helpline, with the number said clearly?',
  'Is it right for someone with memory loss or hearing loss (short sentences, one question at a time)?',
  'Would you change anything for a parent who is alone at home at night?',
];

/** The whole review pack as Markdown. */
export function reviewPackMarkdown(): string {
  const out: string[] = [
    '# Script review: what Saathi says at sensitive moments',
    '',
    'For a mental-health professional, before the pilot. These replies are fixed (code, not the language model), so they can be reviewed word by word. Each is spoken in Hindi with a female voice; the English is a gloss for the reviewer. The pilot does not start while any crisis script is still marked "draft".',
    '',
    '**How to review:** read each script aloud, answer the checklist, and write any change in the Changes column. The developer updates the code, the status becomes "reviewed", and this file is regenerated.',
    '',
    '## Checklist (for every script)',
    '',
    ...CHECKLIST.map((c) => `- [ ] ${c}`),
    '',
  ];
  for (const g of GROUPS) {
    out.push(`## ${g.title}`, '', g.why, '');
    for (const id of g.ids) {
      const t = templates[id];
      out.push(`### \`${id}\` (${t.status})`, '', `> ${t.hi}`, '', `*${t.en}*`, '', '| Reviewer | Date | OK as is? | Changes |', '|---|---|---|---|', '| | | | |', '');
    }
  }
  out.push('## Lines after a family note', '', 'Read after a family note that mentions money or medicines (or a voice note whose words could not be checked).', '');
  for (const [k, line] of Object.entries(CAUTION_LINE)) out.push(`- **${k}:** ${line}`);
  out.push('', '## Sign-off', '', 'I have reviewed every script above.', '', '| Name | Qualification | Date | Signature |', '|---|---|---|---|', '| | | | |', '');
  return out.join('\n');
}

/** Every template appears in the pack exactly once. */
export const packIds = () => GROUPS.flatMap((g) => g.ids);
