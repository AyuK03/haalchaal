// Times are stored as 24-hour "HH:mm" (what the alarm needs) but never shown
// that way: people see "10:30 सुबह · morning".

export type PartOfDay = { hi: string; en: string };

const PARTS: { from: number; hi: string; en: string }[] = [
  { from: 0, hi: 'रात', en: 'night' },
  { from: 5, hi: 'सुबह', en: 'morning' },
  { from: 12, hi: 'दोपहर', en: 'afternoon' },
  { from: 16, hi: 'शाम', en: 'evening' },
  { from: 20, hi: 'रात', en: 'night' },
];

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const fromMinutes = (mins: number) => {
  const wrapped = ((mins % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
};

/** Moves a time by `delta` minutes, wrapping round midnight, snapped to `step`. */
export function addMinutes(hhmm: string, delta: number, step = 15): string {
  const snapped = Math.round(toMinutes(hhmm) / step) * step;
  return fromMinutes(snapped + delta);
}

export function partOfDay(hhmm: string): PartOfDay {
  const h = Math.floor(toMinutes(hhmm) / 60);
  const part = [...PARTS].reverse().find((p) => h >= p.from)!;
  return { hi: part.hi, en: part.en };
}

/** "19:00" → { clock: "7:00", hi: "शाम", en: "evening" }. */
export function display(hhmm: string): { clock: string } & PartOfDay {
  const mins = toMinutes(hhmm);
  const h24 = Math.floor(mins / 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { clock: `${h12}:${String(mins % 60).padStart(2, '0')}`, ...partOfDay(hhmm) };
}

/** Spoken and screen-reader form: "7:00 शाम (evening)". */
export function label(hhmm: string): string {
  const d = display(hhmm);
  return `${d.clock} ${d.hi} (${d.en})`;
}
