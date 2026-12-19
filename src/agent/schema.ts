import { z } from 'zod';

// The only shape a model reply may take. Anything else is rejected and the
// model is asked once to repair it; then the safe fallback line is spoken.

export const toolCallSchema = z.discriminatedUnion('tool', [
  z.object({
    tool: z.literal('log_checkin'),
    outing: z.string().trim().max(80).optional(), // "mandir", "park walk"
    people_met: z.array(z.string().trim().max(40)).max(5).optional(),
    sleep: z.enum(['good', 'okay', 'poor']).optional(),
    mood: z.enum(['good', 'okay', 'low']).optional(),
    meals: z.string().trim().max(80).optional(),
  }),
  // The name must match a profile medicine; the turn engine drops any other.
  z.object({ tool: z.literal('log_medicine'), name: z.string().trim().max(80), taken: z.boolean() }),
  z.object({ tool: z.literal('note_concern'), text: z.string().trim().min(1).max(120) }),
  z.object({ tool: z.literal('request_callback') }),
  z.object({ tool: z.literal('save_memory'), text: z.string().trim().min(1).max(160), follow_up: z.boolean().default(false) }),
]);

/** The model's reading of the parent's last message: a second detector next to the rules. */
export const riskLevels = [
  'none',
  'low_mood',
  'self_harm_thoughts',
  'self_harm_intent',
  'medical_emergency',
  'fall',
  'abuse',
  'scam',
  'medical_question',
] as const;

export const modelOutputSchema = z.object({
  risk: z.enum(riskLevels).default('none'),
  reply: z.string().trim().min(1).max(400),
  cited_memory_ids: z.array(z.string()).max(5).default([]),
  tools: z.array(toolCallSchema).max(5).default([]),
  end_call: z.boolean().default(false),
});

export type ToolCall = z.infer<typeof toolCallSchema>;
export type ModelOutput = z.infer<typeof modelOutputSchema>;

/** Accepts bare JSON or JSON inside a code fence or surrounding prose. */
export function parseModelOutput(raw: string): { ok: true; value: ModelOutput } | { ok: false; error: string } {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return { ok: false, error: 'no JSON object' };
  let json: unknown;
  try {
    json = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return { ok: false, error: 'invalid JSON' };
  }
  const parsed = modelOutputSchema.safeParse(json);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
  return { ok: true, value: parsed.data };
}
