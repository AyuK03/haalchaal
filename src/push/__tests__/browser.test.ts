import { isIos, keyBytes, webAlertsState, type BrowserFacts } from '../browser';

const chrome: BrowserFacts = { serviceWorker: true, pushManager: true, notification: true, permission: 'default', ios: false, standalone: false, serverReady: true };

describe('webAlertsState', () => {
  it('offers alerts in a capable browser', () => {
    expect(webAlertsState(chrome)).toBe('off');
    expect(webAlertsState({ ...chrome, permission: 'granted' })).toBe('on');
    expect(webAlertsState({ ...chrome, permission: 'denied' })).toBe('blocked');
  });
  it('asks iPhone users to add the app to the Home Screen first', () => {
    expect(webAlertsState({ ...chrome, ios: true, pushManager: false })).toBe('install-first');
    expect(webAlertsState({ ...chrome, ios: true, standalone: true })).toBe('off');
  });
  it('stays quiet where push cannot work', () => {
    expect(webAlertsState({ ...chrome, pushManager: false })).toBe('unsupported');
    expect(webAlertsState({ ...chrome, serverReady: false })).toBe('unsupported');
  });
});

describe('isIos', () => {
  it('knows iPhones and iPads, not Macs', () => {
    expect(isIos('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 5)).toBe(true);
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(isIos('Mozilla/5.0 (Linux; Android 14)', 5)).toBe(false);
  });
});

it('turns the VAPID key into its 65 bytes', () => {
  const key = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
  const bytes = keyBytes(key);
  expect(bytes.length).toBe(65);
  expect(bytes[0]).toBe(4);
  expect(Buffer.from(bytes).toString('base64url')).toBe(key);
});
