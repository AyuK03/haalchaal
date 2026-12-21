import type { PlaceName } from '../../modules/haalchaal-ring';
import { mapsLink, type Place } from '../help/plan';

// "मैं कहाँ हूँ?": what the parent hears and what the family is told, worked out
// without the phone, so it is tested. Calm, plain Hindi; never alarming.

export type Point = { lat: number; lng: number };

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

/** Metres between two points (haversine). */
export function distanceM(a: Point, b: Point): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compass bearing from a to b, 0-360 (0 = north). */
export function bearing(a: Point, b: Point): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const DIRECTIONS = ['उत्तर', 'उत्तर-पूर्व', 'पूर्व', 'दक्षिण-पूर्व', 'दक्षिण', 'दक्षिण-पश्चिम', 'पश्चिम', 'उत्तर-पश्चिम'];
export const directionHi = (deg: number) => DIRECTIONS[Math.round(deg / 45) % 8];

/** "400 मीटर", "डेढ़ किलोमीटर": rounded the way people say it. */
export function distanceHi(m: number): string {
  if (m < 1000) return `${Math.max(50, Math.round(m / 50) * 50)} मीटर`;
  if (m >= 2_750) return `${Math.round(m / 1000)} किलोमीटर`;
  const km = Math.round(m / 500) / 2; // half kilometres up close
  return km === 1.5 ? 'डेढ़ किलोमीटर' : km === 2.5 ? 'ढाई किलोमीटर' : `${km} किलोमीटर`;
}

/** Street, area and city, without repeats: "गांधी रोड, लाजपत नगर, लखनऊ". */
export function placeText(p: PlaceName | null): string | null {
  const parts = [p?.street, p?.area, p?.city].map((x) => x?.trim()).filter((x): x is string => !!x);
  return parts.length ? [...new Set(parts)].join(', ') : null;
}

/** Within this, they are home (or the fix cannot tell them apart). */
const AT_HOME_M = 60;
/** Further than this from home, the family is told urgently. */
export const FAR_M = 1000;

export type Where = {
  here: Place | null; // null: no fix
  home: Point | null; // null: the pin was never set
  name: PlaceName | null; // null: offline or no geocoder
  landmark?: string; // the family's hint, finishing "आपका घर …"
  address?: string;
};

export type WhereAnswer = {
  lines: string[]; // shown big and spoken, in order
  distance: number | null; // metres from home
  atHome: boolean;
};

/** What the parent sees and hears. */
export function whereAnswer(w: Where): WhereAnswer {
  const lines = ['घबराइए नहीं, मैं बताती हूँ।'];
  const distance = w.here && w.home ? distanceM(w.here, w.home) : null;
  const atHome = distance !== null && distance <= Math.max(AT_HOME_M, Math.min(w.here?.accuracy ?? 0, 150));
  const where = placeText(w.name);

  if (!w.here) {
    lines.push('अभी फ़ोन को आपकी जगह पता नहीं चल पा रही है।');
  } else if (atHome) {
    lines.push('आप अपने घर पर ही हैं। यह आपका अपना घर है, आप सुरक्षित हैं।');
  } else {
    if (where) lines.push(`आप अभी ${where} के पास हैं।`);
    if (distance !== null) lines.push(`आपका घर यहाँ से लगभग ${distanceHi(distance)} दूर है, ${directionHi(bearing(w.here, w.home!))} की ओर।`);
  }
  if (!atHome && w.landmark) lines.push(`आपका घर ${w.landmark} है।`);
  if (!atHome && w.address && (!w.home || !w.here)) lines.push(`घर का पता: ${w.address}`);
  lines.push(atHome ? 'चाहें तो परिवार को फ़ोन कर लीजिए।' : 'नीचे बटन दबाकर घर का रास्ता देखिए, या परिवार को फ़ोन कीजिए।');
  return { lines, distance, atHome };
}

/** Google Maps walking directions home (free: opens the Maps app or website). */
export const directionsUrl = (home: Point) => `https://www.google.com/maps/dir/?api=1&destination=${home.lat.toFixed(6)},${home.lng.toFixed(6)}&travelmode=walking`;

/** The family's alert: urgent when far from home, plain information otherwise. */
export function whereAlert(here: Place | null, distance: number | null): { severity: 'high' | 'info'; detail: string } {
  const far = distance !== null && distance > FAR_M;
  const from = distance === null ? '' : ` About ${distance < 1000 ? `${Math.round(distance / 50) * 50} m` : `${(distance / 1000).toFixed(1)} km`} from home.`;
  const at = here ? ` Location (within ${Math.round(here.accuracy)} m): ${mapsLink(here)}` : ' The phone could not find its location.';
  return { severity: far ? 'high' : 'info', detail: `Pressed "Where am I?".${from}${at}`.slice(0, 300) };
}

/** A parent may press again and again: tell the family once per 10 minutes, unless it became urgent. */
export function shouldTell(last: { at: number; severity: 'high' | 'info' } | null, now: number, severity: 'high' | 'info'): boolean {
  if (!last || now - last.at > 10 * 60_000) return true;
  return severity === 'high' && last.severity === 'info';
}
