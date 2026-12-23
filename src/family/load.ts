import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '../backend/client';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../backend/config';
import { familyEmail, myElder } from '../backend/pairing';
import { demoDay, type CoachHook, type DaySummary } from './demo';
import { demoTrends } from './demoTrends';
import type { TrendInput } from '../insights/trends';
import { medicineDay, type MedicineDay, type MedicineLogRow } from '../medicine/plan';
import { coachNames, privateCoachRequest } from './coachPrivacy';
import { loadCareProfile } from './profile';
import { helpBanner, toDaySummary, type AlertRow, type SummaryRow } from './fromRows';

/** Shown whether or not a call has happened yet: a Help press, today's medicines and the week's alerts. */
export type CareNow = { help: ReturnType<typeof helpBanner>; medicines: MedicineDay | null; alerts: AlertRow[] };

/** What the family screens show: the sample day until a real one exists. */
export type FamilyState =
  | { kind: 'loading' }
  | { kind: 'sample'; day: DaySummary; alerts: AlertRow[] } // not signed in (a visitor to the demo)
  | { kind: 'setup' } // signed in, no parent added yet
  | { kind: 'circle'; addressAs: string; role: 'neighbour' | 'safety_contact'; help: CareNow['help']; alerts: AlertRow[] } // a neighbour or safety contact: their alerts only
  | ({ kind: 'empty'; addressAs: string } & CareNow) // no call yet
  | ({ kind: 'real'; day: DaySummary; addressAs: string; rows: SummaryRow[]; latestSlot: string } & CareNow);

const WEEK_MS = 7 * 86_400_000;

export async function loadFamilyDay(now = new Date()): Promise<FamilyState> {
  if (!(await familyEmail())) return { kind: 'sample', day: demoDay, alerts: demoTrends(now).alerts };
  const elder = await myElder();
  const since = new Date(now.getTime() - WEEK_MS).toISOString();
  if (!elder) {
    // A neighbour or safety contact cannot read the parent's profile, only the alerts meant for them.
    const { data: circle } = await supabase.rpc('circle_elders');
    const mine = ((circle ?? []) as { elder_id: string; address_as: string; role: string }[]).find((c) => c.role === 'neighbour' || c.role === 'safety_contact');
    if (!mine) return { kind: 'setup' };
    const { data } = await supabase.from('alerts').select('id, rule, severity, created_at, acked_at, detail, feedback').eq('elder_id', mine.elder_id).gte('created_at', since).order('created_at', { ascending: false }).limit(10);
    const alerts = (data ?? []) as AlertRow[];
    return { kind: 'circle', addressAs: mine.address_as || 'your parent', role: mine.role as 'neighbour' | 'safety_contact', help: helpBanner(alerts, now), alerts };
  }
  const [summaries, alerts, medicines] = await Promise.all([
    supabase
      .from('daily_summaries')
      .select('slot, status, mood, outing, people_met, concerns, summary, minutes')
      .eq('elder_id', elder.id)
      .order('slot', { ascending: false })
      .limit(6),
    supabase.from('alerts').select('id, rule, severity, created_at, acked_at, detail, feedback').eq('elder_id', elder.id).gte('created_at', since).order('created_at', { ascending: false }).limit(10),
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
  const care: CareNow = { help: helpBanner(alertRows, now), medicines: medicineDay((medicines.data ?? []) as MedicineLogRow[]), alerts: alertRows };
  if (!rows.length) return { kind: 'empty', addressAs: elder.addressAs, ...care };
  const day = toDaySummary(rows[0], [], elder.addressAs, now); // alerts have their own list on Today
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
  const profile = (await loadCareProfile().catch(() => null))?.profile ?? null;
  const request = privateCoachRequest(state.addressAs, state.rows, coachNames(profile, state.rows));
  const res = await fetch(`${SUPABASE_URL}/functions/v1/call-coach`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}` },
    body: JSON.stringify(request.body),
  });
  if (!res.ok) throw new Error(`call-coach ${res.status}`);
  const body = (await res.json()) as { hooks?: { title: string; detail: string }[] };
  const hooks = (body.hooks ?? []).map((h, i) => ({ id: `${state.latestSlot}-${i}`, title: request.restore(h.title), detail: request.restore(h.detail) }));
  await AsyncStorage.setItem(HOOKS_KEY, JSON.stringify({ slot: state.latestSlot, hooks }));
  return hooks;
}

/** "Seen", or "useful" / "wrong" (which also marks it seen). The database lets family change only these columns. */
export async function markAlert(id: string, feedback?: 'useful' | 'wrong'): Promise<void> {
  const uid = (await supabase.auth.getSession()).data.session?.user.id;
  if (!uid) throw new Error('signed out');
  const seen = { acked_by: uid, acked_at: new Date().toISOString() };
  const { error } = await supabase
    .from('alerts')
    .update(feedback ? { ...seen, feedback } : seen)
    .eq('id', id);
  if (error) throw error;
}

/** Everything the Trends screen needs: the sample family for visitors, else six months of real rows. */
export type TrendState =
  | { kind: 'loading' }
  | { kind: 'setup' }
  | { kind: 'error' }
  | { kind: 'ready'; sample: boolean; addressAs: string; name: string; input: TrendInput };

const PAGE = 1000; // the API's row cap per request

/** All rows of a query, a page at a time (three months of medicine logs can pass the cap). */
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
    if ((data ?? []).length < PAGE) return out;
  }
}

export async function loadTrends(now = new Date()): Promise<TrendState> {
  if (!(await familyEmail())) return { kind: 'ready', sample: true, addressAs: demoDay.addressAs, name: 'Kamla Devi', input: demoTrends(now) };
  const elder = await myElder();
  if (!elder) return { kind: 'setup' };
  const since = new Date(now.getTime() - 184 * 86_400_000).toISOString(); // a quarter and the one before it
  const [summaries, medicines, alerts] = await Promise.all([
    allRows<SummaryRow>((a, b) =>
      supabase
        .from('daily_summaries')
        .select('slot, status, mood, outing, people_met, concerns, summary, minutes, sleep, recall, fluency')
        .eq('elder_id', elder.id)
        .gte('slot', since)
        .order('slot')
        .range(a, b),
    ),
    allRows<MedicineLogRow>((a, b) => supabase.from('medicine_logs').select('slot, medicines, outcome').eq('elder_id', elder.id).gte('created_at', since).order('created_at').range(a, b)),
    allRows<AlertRow>((a, b) =>
      supabase.from('alerts').select('id, rule, severity, created_at, acked_at, detail, feedback').eq('elder_id', elder.id).gte('created_at', since).order('created_at').range(a, b),
    ),
  ]);
  return { kind: 'ready', sample: false, addressAs: elder.addressAs, name: elder.name || elder.addressAs, input: { summaries, medicines, alerts } };
}
