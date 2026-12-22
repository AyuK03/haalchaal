import { esc } from '../insights/report';
import { palette } from '../ui/tokens';

// The story book: every answered question, in the parent's own words, as text to
// share from a phone or a page to print on the web. Everything is escaped: the
// answers are transcripts.

export type BookStory = { question: string; from_name: string | null; answer: string | null; answered_at: string | null };

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const answered = (xs: BookStory[]) => xs.filter((s) => s.answer).sort((a, b) => (a.answered_at ?? '').localeCompare(b.answered_at ?? ''));

export const bookTitle = (name: string) => `${name}'s stories`;

export function storyText(name: string, s: BookStory): string {
  return [`“${s.question}”${s.from_name ? ` (asked by ${s.from_name})` : ''}`, '', s.answer ?? '', '', `${name}, ${day(s.answered_at)}. Told to Saathi, HaalChaal.`].join('\n');
}

export function bookText(name: string, stories: BookStory[]): string {
  return [bookTitle(name), 'In their own words, as told to Saathi.', '', ...answered(stories).flatMap((s) => [`“${s.question}”`, s.answer ?? '', `${day(s.answered_at)}`, ''])].join('\n');
}

export function bookHtml(name: string, stories: BookStory[]): string {
  const body = answered(stories)
    .map((s) => `<section><h2>${esc(s.question)}</h2><p>${esc(s.answer ?? '')}</p><p class="meta">${esc([s.from_name ? `Asked by ${s.from_name}` : '', day(s.answered_at)].filter(Boolean).join(' · '))}</p></section>`)
    .join('');
  return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8"><title>${esc(bookTitle(name))}</title><style>
body{font:17px/1.7 Georgia,'Noto Serif Devanagari',serif;color:${palette.ink};max-width:680px;margin:32px auto;padding:0 20px}
h1{font-size:30px;margin:0 0 4px}p.sub{margin:0 0 28px;color:${palette.inkSoft};font-style:italic}
section{page-break-inside:avoid;margin:0 0 28px;padding-left:16px;border-left:3px solid ${palette.terracotta}}
h2{font-size:18px;margin:0 0 6px}p{margin:0 0 6px}p.meta{font-size:13px;color:${palette.inkSoft}}@page{margin:18mm}
</style></head><body><h1>${esc(bookTitle(name))}</h1><p class="sub">In their own words, as told to Saathi.</p>${body}</body></html>`;
}

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

/** For visitors who are not signed in: a sample family's book. */
export const SAMPLE_STORIES = [
  {
    id: 'sample-1',
    question: 'Aapki aur Babuji ki shaadi kaise hui thi?',
    from_name: 'Rohit',
    answer: 'Hamari shaadi Almora mein hui thi, 1968 mein. Us din bahut baarish ho rahi thi, baraat do ghante der se aayi. Tumhare Babuji itne ghabraye hue the ki pagdi ulti pehen li thi. Sab hans pade the.',
    tries: 1,
    created_at: ago(9),
    asked_at: ago(8),
    answered_at: ago(8),
  },
  {
    id: 'sample-2',
    question: 'Bachpan mein aapka sabse pasandeeda tyohaar kaunsa tha?',
    from_name: 'Priya',
    answer: 'Holi. Hum sab bachche subah se tesu ke phool ubaal kar rang banate the. Maa gujiya banati thi aur hum chupke se rasoi se utha lete the.',
    tries: 1,
    created_at: ago(5),
    asked_at: ago(4),
    answered_at: ago(4),
  },
  { id: 'sample-3', question: 'Aapki pehli naukri kaisi thi?', from_name: 'Aarav', answer: null, tries: 0, created_at: ago(1), asked_at: null, answered_at: null },
];
