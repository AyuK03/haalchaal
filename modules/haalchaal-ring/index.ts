import { requireOptionalNativeModule } from 'expo';

export type RingStatus = {
  exactAlarms: boolean;
  fullScreen: boolean;
  notificationsOn: boolean;
  batteryUnrestricted: boolean;
  /** Saathi's card is on the home screen. */
  widgetPlaced: boolean;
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
  pinWidget(): boolean;
  openAppSettings(): void;
  setMedicineReminders(reminders: Record<string, string>): Record<string, number>;
  getMedicineReminders(): Record<string, string>;
  getMedicineLog(): string;
  medicineTaken(slot: string): void;
  medicineLater(slot: string): 'later' | 'missed' | 'taken';
  quietMedicine(): void;
  callNumber(number: string): boolean;
  getLocation(timeoutMs: number): Promise<{ lat: number; lng: number; accuracy: number } | null>;
  pushAvailable(): boolean;
  getPushToken(): Promise<string | null>;
  describePlace(lat: number, lng: number): Promise<PlaceName | null>;
};

/** A place name from the phone's geocoder; any part may be missing. */
export type PlaceName = { street?: string | null; area?: string | null; city?: string | null; line?: string | null };

/** One medicine reminder that rang: `label` holds the medicines due then, one per line. */
export type MedicineLogEntry = {
  slot: string; // local "YYYY-MM-DDTHH:mm"
  time: string;
  label: string;
  dueAt: number;
  firedAt: number;
  rings: number;
  laters: number;
  outcome?: 'taken' | 'missed';
  outcomeAt?: number;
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

export function readMedicineLog(): MedicineLogEntry[] {
  if (!Ring) return [];
  try {
    return JSON.parse(Ring.getMedicineLog()) as MedicineLogEntry[];
  } catch {
    return [];
  }
}
