// Pure helpers for the daily call times ("HH:mm", 24-hour, as the alarm stores them).

export const MAX_CALLS = 3;
export const MIN_GAP_MINUTES = 60;

const mins = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** Sorted, without duplicates: what the alarm should be given. */
export const cleanTimes = (times: string[]) => [...new Set(times)].sort();

/** Two calls closer than an hour (also across midnight), or null. */
export function tooClose(times: string[], gap = MIN_GAP_MINUTES): [string, string] | null {
  const t = cleanTimes(times);
  if (t.length < 2) return null;
  for (let i = 0; i < t.length; i++) {
    const a = t[i];
    const b = t[(i + 1) % t.length]; // the last call is compared with the next day's first
    const diff = (mins(b) - mins(a) + 1440) % 1440;
    if (diff < gap) return [a, b];
  }
  return null;
}

/** The next call after `now`: its time and how many minutes away it is. */
export function nextCall(times: string[], now: Date): { time: string; inMinutes: number } | null {
  const t = cleanTimes(times);
  if (!t.length) return null;
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const later = t.find((x) => mins(x) > nowMins);
  const time = later ?? t[0];
  return { time, inMinutes: later ? mins(time) - nowMins : 1440 - nowMins + mins(time) };
}

/** "3 घंटे 20 मिनट में" and "in 3 h 20 min". */
export function inWords(minutes: number): { hi: string; en: string } {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hi = [h ? `${h} घंटे` : '', m ? `${m} मिनट` : ''].filter(Boolean).join(' ') || 'अभी';
  const en = [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ') || 'now';
  return { hi: hi === 'अभी' ? hi : `${hi} में`, en: en === 'now' ? en : `in ${en}` };
}
