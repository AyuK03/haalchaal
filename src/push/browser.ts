// Web push in the family's browser: what the browser can do, decided from plain
// facts so it is tested without a browser.

/** What the "alerts on this device" card offers. */
export type AlertsState = 'unsupported' | 'install-first' | 'off' | 'on' | 'blocked';

export type BrowserFacts = {
  serviceWorker: boolean;
  pushManager: boolean;
  notification: boolean;
  permission: 'default' | 'granted' | 'denied';
  ios: boolean;
  standalone: boolean;
  serverReady: boolean; // the server has VAPID keys
};

export function webAlertsState(f: BrowserFacts): AlertsState {
  // iPhone and iPad allow web push only for a site added to the Home Screen (iOS 16.4+).
  if (f.ios && !f.standalone) return 'install-first';
  if (!f.serviceWorker || !f.pushManager || !f.notification || !f.serverReady) return 'unsupported';
  if (f.permission === 'denied') return 'blocked';
  return f.permission === 'granted' ? 'on' : 'off';
}

/** iPadOS reports itself as a Mac, but a Mac has no touch screen. */
export const isIos = (userAgent: string, maxTouchPoints: number) =>
  /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);

/** The VAPID key as the browser's subscribe() wants it. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}
