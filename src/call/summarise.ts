import { z } from 'zod';

import type { ChatMessage, Llm } from '../agent/turn';
import { makeRedactor } from '../agent/pii';
import type { AiSummary, Line } from './record';

// At the end of a conversation, one model call reads what was said and writes
// the family's note: sleep, meals, worries, plans, in plain English. The turns'
// own logging misses much of this. If the model is unreachable or returns
// anything unexpected, the caller falls back to the logged facts.

const summarySchema = z.object({
  summary: z.string().trim().min(1).max(600),
  mood: z.enum(['good', 'okay', 'low']).nullable().catch(null),
  outing: z.string().trim().max(120).nullable().catch(null),
  people_met: z.array(z.string().trim().min(1).max(40)).max(5).catch([]),
  concerns: z.array(z.string().trim().min(1).max(120)).max(6).catch([]),
});

const SYSTEM = `You write a short note for a family about their elderly parent's daily chat with Saathi, a companion app.
Use only what the PARENT said in the transcript. Never guess or add anything. Saathi's lines are context only.
The parent may write Hindi in Roman letters with spelling mistakes; read it as Hindi.
Return only one JSON object:
{"summary": "<2-3 plain English sentences in the third person: how they are, what they did, sleep, meals, plans, anything they asked for>",
 "mood": "good" | "okay" | "low" | null,
 "outing": "<where they went today, a few words>" | null (null if they stayed home or did not say),
 "people_met": ["<names or relations they met today>"],
 "concerns": ["<each worry the family should know, a few words: 'Not sleeping well', 'Skipped dinner, not hungry', 'Knee pain'>"]}
Refer to the parent as "they" or by the given name. No medical advice, no diagnosis.`;

export function summaryMessages(addressAs: string, transcript: Line[]): ChatMessage[] {
  const text = transcript.map((l) => `${l.who === 'parent' ? 'PARENT' : 'SAATHI'}: ${l.text.replace(/\s+/g, ' ').slice(0, 300)}`).join('\n');
  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: `The parent is called "${addressAs.slice(0, 40)}".\n<transcript>\n${text}\n</transcript>` },
  ];
}

/** The summariser's reading of the call, or null (no parent lines, model down, bad output). */
export async function summariseCall(llm: Llm, addressAs: string, transcript: Line[], privateNames: string[] = []): Promise<AiSummary | null> {
  if (!transcript.some((l) => l.who === 'parent')) return null;
  const redactor = makeRedactor(privateNames);
  try {
    const raw = await llm(summaryMessages(addressAs, transcript).map((m) => ({ ...m, content: redactor.redact(m.content) })));
    const start = raw.indexOf('{');
    const parsed = summarySchema.safeParse(JSON.parse(raw.slice(start, raw.lastIndexOf('}') + 1)));
    if (!parsed.success) return null;
    const v = parsed.data;
    const r = (s: string) => redactor.restore(s);
    return { summary: r(v.summary), mood: v.mood, outing: v.outing ? r(v.outing) : null, people_met: v.people_met.map(r), concerns: v.concerns.map(r) };
  } catch {
    return null;
  }
}
