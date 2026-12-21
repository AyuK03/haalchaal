import AsyncStorage from '@react-native-async-storage/async-storage';

import { Ring } from '../../modules/haalchaal-ring';
import { supabase } from '../backend/client';
import { pairedElderId } from '../backend/pairing';
import { cleanTimes } from '../ring/schedule';

// The parent's phone tells the server its push token, its time zone and the call
// times its alarms are armed for, so the server can ring as a backup when the phone's
// maker has killed the alarms. Sent when something changed, and at least daily.

const REPORTED_KEY = 'haalchaal.deviceReported';
const DAY_MS = 86_400_000;

const timeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
};

/** Never throws: the daily call must not depend on the network. */
export async function reportDevice(now = Date.now()): Promise<void> {
  try {
    if (!Ring || !(await pairedElderId())) return;
    const report = { p_token: await Ring.getPushToken().catch(() => null), p_time_zone: timeZone(), p_call_times: cleanTimes(Ring.getDailyTimes()) };
    const key = JSON.stringify(report);
    const last = JSON.parse((await AsyncStorage.getItem(REPORTED_KEY)) ?? 'null') as { key: string; at: number } | null;
    if (last?.key === key && now - last.at < DAY_MS) return;
    const { error } = await supabase.rpc('report_device', report);
    if (!error) await AsyncStorage.setItem(REPORTED_KEY, JSON.stringify({ key, at: now }));
  } catch {
    // offline: the next wake tries again
  }
}
