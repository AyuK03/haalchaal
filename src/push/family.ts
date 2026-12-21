import Constants from 'expo-constants';
import { PermissionsAndroid, Platform, type Permission } from 'react-native';

import { Ring } from '../../modules/haalchaal-ring';
import { supabase } from '../backend/client';
import { SUPABASE_URL } from '../backend/config';
import { familyEmail } from '../backend/pairing';
import { isIos, keyBytes, webAlertsState, type AlertsState } from './browser';

// Alerts on a family member's phone (FCM) or in their browser (web push). The
// permission is asked only when they tap "Turn on alerts"; after that the endpoint is
// saved again on every wake, so a new token or subscription reaches the server.

// A plain name: PermissionsAndroid.PERMISSIONS is undefined on web, where this file also loads.
const POST_NOTIFICATIONS = 'android.permission.POST_NOTIFICATIONS' as Permission;
const needsAndroidPermission = () => Platform.OS === 'android' && Number(Platform.Version) >= 33;

// Served under the site's base path (/haalchaal on GitHub Pages), from public/sw.js.
const BASE = process.env.EXPO_BASE_URL ?? (Constants.expoConfig?.experiments?.baseUrl as string | undefined) ?? '';
const SW_URL = `${BASE}/sw.js`;

async function vapidKey(): Promise<string | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/notify`);
    return res.ok ? (((await res.json()) as { vapidPublicKey?: string | null }).vapidPublicKey ?? null) : null;
  } catch {
    return null;
  }
}

const save = (kind: 'fcm' | 'web', token: string, p256dh?: string, auth?: string) =>
  supabase.rpc('save_push_endpoint', { p_kind: kind, p_token: token, p_p256dh: p256dh ?? null, p_auth: auth ?? null });

async function saveWebSubscription(sub: PushSubscription) {
  const json = sub.toJSON();
  if (json.endpoint && json.keys?.p256dh && json.keys.auth) await save('web', json.endpoint, json.keys.p256dh, json.keys.auth);
}

async function subscribeWeb(): Promise<boolean> {
  const key = await vapidKey();
  if (!key) return false;
  const reg = await navigator.serviceWorker.register(SW_URL, { scope: `${BASE}/` });
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
  await saveWebSubscription(sub);
  return true;
}

async function saveAndroidToken(): Promise<boolean> {
  const token = await Ring?.getPushToken().catch(() => null);
  if (!token) return false;
  return !(await save('fcm', token)).error;
}

export async function alertsState(): Promise<AlertsState> {
  if (Platform.OS === 'android') {
    if (!Ring?.pushAvailable()) return 'unsupported';
    const granted = !needsAndroidPermission() || (await PermissionsAndroid.check(POST_NOTIFICATIONS).catch(() => false));
    return granted ? 'on' : 'off';
  }
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'unsupported';
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  const facts = {
    serviceWorker: 'serviceWorker' in navigator,
    pushManager: 'PushManager' in window,
    notification: 'Notification' in window,
    permission: 'Notification' in window ? Notification.permission : ('default' as const),
    ios: isIos(navigator.userAgent, navigator.maxTouchPoints ?? 0),
    standalone,
    serverReady: true,
  };
  // Only a browser that could subscribe asks whether the server is ready.
  const before = webAlertsState(facts);
  if (before === 'off' || before === 'on') facts.serverReady = !!(await vapidKey());
  return webAlertsState(facts);
}

/** After the family member taps the button: asks permission, then saves this device. */
export async function turnOnAlerts(): Promise<AlertsState> {
  try {
    if (Platform.OS === 'android') {
      if (needsAndroidPermission()) {
        const r = await PermissionsAndroid.request(POST_NOTIFICATIONS);
        if (r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) Ring?.openNotificationSettings();
        if (r !== PermissionsAndroid.RESULTS.GRANTED) return 'off';
      }
      await saveAndroidToken();
      return 'on';
    }
    if ((await Notification.requestPermission()) !== 'granted') return Notification.permission === 'denied' ? 'blocked' : 'off';
    return (await subscribeWeb()) ? 'on' : 'unsupported';
  } catch {
    return alertsState();
  }
}

/** On every wake, for a signed-in family member who turned alerts on. Never throws. */
export async function registerPush(): Promise<void> {
  try {
    if (!(await familyEmail())) return;
    if (Platform.OS === 'android') {
      if ((await alertsState()) === 'on') await saveAndroidToken();
    } else if (Platform.OS === 'web' && 'Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
      await subscribeWeb();
    }
  } catch {
    // offline or unsupported: the next wake tries again
  }
}
