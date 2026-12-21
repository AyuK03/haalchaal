// Release tags, in order: the test builds (ring-test-1, ring-test-2, …) and then the
// launch builds (v1.0.0, v1.2.3, …), which are always newer than any test build.

type Parsed = { stage: 0 | 1; parts: number[] };

function parse(tag: string | null | undefined): Parsed | null {
  if (!tag) return null;
  const test = /^ring-test-(\d+)$/.exec(tag.trim());
  if (test) return { stage: 0, parts: [Number(test[1])] };
  const v = /^v(\d+)\.(\d+)\.(\d+)$/.exec(tag.trim());
  return v ? { stage: 1, parts: [Number(v[1]), Number(v[2]), Number(v[3])] } : null;
}

/** True only when both tags are known and `latest` comes after `current`. */
export function isNewer(latest: string | null | undefined, current: string | null | undefined): boolean {
  const a = parse(latest);
  const b = parse(current);
  if (!a || !b) return false; // a build from a branch, or an odd tag: never nag
  if (a.stage !== b.stage) return a.stage > b.stage;
  for (let i = 0; i < a.parts.length; i++) {
    if (a.parts[i] !== b.parts[i]) return a.parts[i] > b.parts[i];
  }
  return false;
}
