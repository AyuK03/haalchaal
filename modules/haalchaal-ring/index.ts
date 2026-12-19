import { requireOptionalNativeModule } from 'expo';

export type RingStatus = {
  exactAlarms: boolean;
  fullScreen: boolean;
  notificationsOn: boolean;
  batteryUnrestricted: boolean;
  sdk: number;
  manufacturer: string;
  model: string;
};

export type RingLogEntry = {
  slot: string; // scheduled call, local "YYYY-MM-DDTHH:mm"
  time: string; // "HH:mm", or "test"
  source: 'alarm' | 'push';
  dueAt: number; // ms
  firedAt: number; // ms
  exact: boolean;
  fullScreen: boolean;
  notificationsOn: boolean;
  batteryUnrestricted: boolean;
  screenOn: boolean;
  sdk: number;
  outcome?: 'answered' | 'declined';
  outcomeAt?: number;
};

type NativeRing = {
  setDailyTimes(times: string[]): Record<string, number>;
  getDailyTimes(): string[];
  getSince(): number;
  rearm(): void;
  scheduleTest(delaySeconds: number): number;
  getLog(): string;
  clearLog(): void;
  markOutcome(slot: string, outcome: 'answered' | 'declined'): void;
  releaseLockScreen(): void;
  getStatus(): RingStatus;
  openExactAlarmSettings(): void;
  openFullScreenSettings(): void;
  requestBatteryUnrestricted(): void;
  openNotificationSettings(): void;
  openAppSettings(): void;
};

/** Null on web and iOS, where the daily ring is not available yet. */
export const Ring = requireOptionalNativeModule<NativeRing>('HaalchaalRing');

export function readRingLog(): RingLogEntry[] {
  if (!Ring) return [];
  try {
    return JSON.parse(Ring.getLog()) as RingLogEntry[];
  } catch {
    return [];
  }
}
