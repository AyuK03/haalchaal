import { medicinesTakeaway, minutesTakeaway, moodTakeaway, namingTakeaway, outingsTakeaway, RECALL_CAPTION, recallTakeaway, sleepTakeaway } from './takeaways';
import { palette } from '../ui/tokens';
import { shortDate, type Insights } from './trends';

// The one-page "doctor visit" summary for a period: plain sentences from the same
// rules as the Trends screen, shared as text on phones and printed on the web.

export type Report = { title: string; subtitle: string; sections: { heading: string; lines: string[] }[]; footer: string };

export const REPORT_FRAMING = 'For discussing with the doctor; not a diagnosis.';

const RULE_NAME: Record<string, string> = {
  missed_twice: 'two missed calls in a row',
  phone_silent: 'phone silent at call time',
  low_mood_3: 'three low-mood calls in a row',
  no_outing_week: 'a week without going out',
  memory_trend: 'lower memory-game scores',
  medicine_missed: 'medicine missed',
  callback_request: 'asked for a call',
  help_button: 'Help button pressed',
  fall: 'mentioned a fall',
  emergency: 'possible emergency',
  scam: 'possible scam call',
  medical_question: 'asked about changing a medicine',
  crisis_active: 'crisis words',
  crisis_passive: 'very low, spoke of not wanting to live',
};

export function buildReport(x: Insights, name: string): Report {
  const { cur, days } = x;
  const concerns = new Map<string, number>();
  days.forEach((d) => d.concerns.forEach((c) => concerns.set(c, (concerns.get(c) ?? 0) + 1)));
  const topConcerns = [...concerns].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
  const rules = new Map<string, number>();
  // abuse reports are for safety contacts only; never printed in a family report
  x.alerts.filter((a) => a.rule !== 'abuse').forEach((a) => rules.set(a.rule, (rules.get(a.rule) ?? 0) + 1));
  const year = x.to.slice(0, 4);
  return {
    title: `${name}: ${shortDate(x.from)} – ${shortDate(x.to)} ${year}`,
    subtitle: `From Saathi's daily calls and medicine reminders. ${REPORT_FRAMING}`,
    sections: [
      { heading: 'Daily calls', lines: [`Answered ${cur.answered} of ${cur.calls} calls; talked ${cur.minutes} min in all.`, minutesTakeaway(x)] },
      { heading: 'Mood', lines: [moodTakeaway(days), `Days rated good ${cur.moods.good}, okay ${cur.moods.okay}, low ${cur.moods.low}.`] },
      { heading: 'Sleep', lines: [sleepTakeaway(days)] },
      { heading: 'Going out and people', lines: [outingsTakeaway(x)] },
      { heading: 'Medicines', lines: [medicinesTakeaway(days)] },
      { heading: 'Memory game (3 words)', lines: [recallTakeaway(x), RECALL_CAPTION] },
      { heading: 'Naming game (fruits, vegetables, animals)', lines: [namingTakeaway(x)] },
      { heading: 'Concerns mentioned', lines: topConcerns.length ? topConcerns.map(([c, n]) => (n > 1 ? `${c} (${n} days)` : c)) : ['None mentioned.'] },
      {
        heading: 'Alerts',
        lines: rules.size ? [...rules].map(([r, n]) => `${RULE_NAME[r] ?? r.replace(/_/g, ' ')}${n > 1 ? ` ×${n}` : ''}`) : ['None in this period.'],
      },
    ],
    footer: 'Made by HaalChaal from what was said on the calls. Saathi is a companion, not a medical device.',
  };
}

export function reportText(r: Report): string {
  return [r.title, r.subtitle, '', ...r.sections.flatMap((s) => [s.heading.toUpperCase(), ...s.lines.map((l) => `• ${l}`), '']), r.footer].join('\n');
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** A standalone printable page (everything escaped: names and concerns come from calls). */
export function reportHtml(r: Report): string {
  const body = r.sections.map((s) => `<h2>${esc(s.heading)}</h2><ul>${s.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`).join('');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(r.title)}</title><style>
body{font:15px/1.5 system-ui,sans-serif;color:${palette.ink};max-width:720px;margin:24px auto;padding:0 16px}
h1{font-size:22px;margin:0 0 4px}p.sub{margin:0 0 16px;color:${palette.inkSoft}}h2{font-size:15px;margin:14px 0 4px;text-transform:uppercase;letter-spacing:.04em}
ul{margin:0;padding-left:20px}footer{margin-top:20px;font-size:13px;color:${palette.inkSoft};border-top:1px solid ${palette.sandDeep};padding-top:8px}
@page{margin:16mm}</style></head><body><h1>${esc(r.title)}</h1><p class="sub">${esc(r.subtitle)}</p>${body}<footer>${esc(r.footer)}</footer></body></html>`;
}
