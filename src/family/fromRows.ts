import type { DaySummary } from './demo';

// Turns the parent phone's rows (daily_summaries, alerts) into the family's Today
// view. Pure, so what the family reads is tested.

export type SummaryRow = {
  slot: string;
  status: 'answered' | 'missed' | 'declined';
  mood: 'good' | 'okay' | 'low' | null;
  outing: string | null;
  people_met: string[];
  concerns: string[];
  summary: string | null;
  minutes: number | null;
  sleep?: 'good' | 'okay' | 'poor' | null;
  recall?: number | null; // words of 3 recalled in the call's memory game
};
export type AlertRow = { rule: string; severity: string; created_at: string; acked_at: string | null; detail?: string | null };

const MOOD: Record<string, string> = { good: 'Good', okay: 'Okay', low: 'Low' };

/** What each safety alert means for the family, in plain words. */
export const ALERT_TEXT: Record<string, string> = {
  crisis_active: 'Said something worrying about wanting to die. Please call now.',
  crisis_passive: 'Sounded very low and spoke of not wanting to live. Please call today.',
  emergency: 'Mentioned a possible emergency (chest pain, breathlessness or similar). Please call now.',
  fall: 'Mentioned a fall. Please call to check.',
  abuse: 'Said something about being hurt or mistreated.',
  scam: 'Mentioned a call or message asking for money or an OTP. Please check it is not a scam.',
  medical_question: 'Asked about changing a medicine. Saathi said to ask the doctor or you.',
  callback_request: 'Asked you to call.',
  help_button: 'Pressed the Help button. Please call now.',
  medicine_missed: 'Missed a medicine reminder.',
  where_am_i: 'Pressed "Where am I?" and was told the way home. A call would reassure them.',
};

const HELP_SHOWN_MS = 24 * 3_600_000;

/** The latest Help press in the last day, not yet acknowledged: the red banner on Today. */
export function helpBanner(alerts: AlertRow[], now: Date): { at: string; day: string; mapLink: string | null } | null {
  const a = alerts
    .filter((x) => x.rule === 'help_button' && !x.acked_at && now.getTime() - new Date(x.created_at).getTime() < HELP_SHOWN_MS)
    .sort((x, y) => y.created_at.localeCompare(x.created_at))[0];
  if (!a) return null;
  return { at: clock(a.created_at), day: dayLabel(a.created_at, now), mapLink: a.detail?.match(/https:\/\/\S+/)?.[0] ?? null };
}

/** "Today", "Yesterday" or a date, for a call slot. */
export function dayLabel(slot: string, now: Date): string {
  const d = new Date(slot);
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

const clock = (slot: string) => new Date(slot).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

/** The latest call as the Today view shows it; open alerts first in "worth knowing". */
export function toDaySummary(row: SummaryRow, alerts: AlertRow[], addressAs: string, now: Date): DaySummary {
  const answered = row.status === 'answered';
  const signals = [
    row.mood ? { label: 'Mood', value: MOOD[row.mood] } : null,
    row.outing ? { label: 'Went out', value: row.outing } : null,
    row.people_met.length ? { label: 'Met', value: row.people_met.join(', ') } : null,
  ].filter((s): s is { label: string; value: string } => s !== null);
  const open = alerts.filter((a) => !a.acked_at).map((a) => ALERT_TEXT[a.rule] ?? 'Saathi raised an alert. Please call to check.');
  const worthKnowing = [...new Set([...open, ...row.concerns])];
  return {
    addressAs,
    city: '',
    call: { answeredAt: clock(row.slot), minutes: row.minutes ?? 0, status: row.status, day: dayLabel(row.slot, now) },
    story: answered
      ? (row.summary ?? `${addressAs} talked with Saathi.`)
      : `${addressAs} ${row.status === 'declined' ? 'said "later" to' : "didn't take"} Saathi's call. A short call from you would mean a lot.`,
    signals,
    worthKnowing,
    hooks: [],
  };
}
