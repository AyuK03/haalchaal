import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '../backend/client';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../backend/config';
import { familyEmail, myElder } from '../backend/pairing';
import { demoDay, type CoachHook, type DaySummary } from './demo';
import { medicineDay, type MedicineDay, type MedicineLogRow } from '../medicine/plan';
import { helpBanner, toDaySummary, type AlertRow, type SummaryRow } from './fromRows';

/** Shown whether or not a call has happened yet: a Help press and today's medicines. */
export type CareNow = { help: ReturnType<typeof helpBanner>; medicines: MedicineDay | null };

/** What the family screens show: the sample day until a real one exists. */
export type FamilyState =
  | { kind: 'loading' }
  | { kind: 'sample'; day: DaySummary } // not signed in (a visitor to the demo)
  | { kind: 'setup' } // signed in, no parent added yet
  | ({ kind: 'empty'; addressAs: string } & CareNow) // no call yet
  | ({ kind: 'real'; day: DaySummary; addressAs: string; rows: SummaryRow[]; latestSlot: string } & CareNow);

const WEEK_MS = 7 * 86_400_000;

export async function loadFamilyDay(now = new Date()): Promise<FamilyState> {
  if (!(await familyEmail())) return { kind: 'sample', day: demoDay };
  const elder = await myElder();
  if (!elder) return { kind: 'setup' };
  const since = new Date(now.getTime() - WEEK_MS).toISOString();
  const [summaries, alerts, medicines] = await Promise.all([
    supabase
      .from('daily_summaries')
      .select('slot, status, mood, outing, people_met, concerns, summary, minutes')
      .eq('elder_id', elder.id)
      .order('slot', { ascending: false })
      .limit(6),
    supabase.from('alerts').select('rule, severity, created_at, acked_at, detail').eq('elder_id', elder.id).gte('created_at', since).order('created_at', { ascending: false }).limit(10),
    // Two days covers the parent's "today" from any time zone.
    supabase
      .from('medicine_logs')
      .select('slot, medicines, outcome')
      .eq('elder_id', elder.id)
      .gte('created_at', new Date(now.getTime() - 2 * 86_400_000).toISOString())
      .order('created_at', { ascending: false })
      .limit(200),
  ]);
  if (summaries.error) throw summaries.error;
  const rows = (summaries.data ?? []) as SummaryRow[];
  const alertRows = (alerts.data ?? []) as AlertRow[];
  const care: CareNow = { help: helpBanner(alertRows, now), medicines: medicineDay((medicines.data ?? []) as MedicineLogRow[]) };
  if (!rows.length) return { kind: 'empty', addressAs: elder.addressAs, ...care };
  const day = toDaySummary(rows[0], alertRows, elder.addressAs, now);
  return { kind: 'real', day, addressAs: elder.addressAs, rows, latestSlot: rows[0].slot, ...care };
}

const HOOKS_KEY = 'haalchaal.coachHooks';

/**
 * Two or three things to bring up on tonight's call, from the last few days' calls
 * (the call-coach function). Kept per latest call, so reopening costs nothing.
 */
export async function loadHooks(state: Extract<FamilyState, { kind: 'real' }>): Promise<CoachHook[]> {
  const cached = JSON.parse((await AsyncStorage.getItem(HOOKS_KEY)) ?? 'null') as { slot: string; hooks: CoachHook[] } | null;
  if (cached?.slot === state.latestSlot) return cached.hooks;
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) return [];
  const res = await fetch(`${SUPABASE_URL}/functions/v1/call-coach`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}` },
    body: JSON.stringify({
      addressAs: state.addressAs.slice(0, 40),
      // oldest first, as the function expects; only the fields it accepts
      summaries: [...state.rows].reverse().map(({ status, mood, outing, people_met, concerns, summary }) => ({ status, mood, outing, people_met, concerns, summary })),
    }),
  });
  if (!res.ok) throw new Error(`call-coach ${res.status}`);
  const body = (await res.json()) as { hooks?: { title: string; detail: string }[] };
  const hooks = (body.hooks ?? []).map((h, i) => ({ id: `${state.latestSlot}-${i}`, title: h.title, detail: h.detail }));
  await AsyncStorage.setItem(HOOKS_KEY, JSON.stringify({ slot: state.latestSlot, hooks }));
  return hooks;
}
