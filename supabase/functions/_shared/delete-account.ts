// Request checks and Storage paths for the delete-account function. Plain
// TypeScript (no Deno APIs), so Jest tests it too.

export type DeleteRequest = { scope: 'account' } | { scope: 'elder'; elderId: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateDeleteRequest(body: unknown): { ok: true; request: DeleteRequest } | { ok: false; error: string } {
  if (typeof body !== 'object' || body === null) return { ok: false, error: 'body must be an object' };
  const { scope, elder_id } = body as { scope?: unknown; elder_id?: unknown };
  if (scope === 'account') return { ok: true, request: { scope } };
  if (scope === 'elder') {
    if (typeof elder_id !== 'string' || !UUID.test(elder_id)) return { ok: false, error: 'elder_id must be a uuid' };
    return { ok: true, request: { scope, elderId: elder_id } };
  }
  return { ok: false, error: 'scope must be account or elder' };
}

export const NOTES_BUCKET = 'notes';
export const PHOTOS_BUCKET = 'photos';

/**
 * Object names inside a bucket, from what the database returned: a stored
 * path may carry the bucket name in front. Anything that could reach outside the
 * bucket is dropped.
 */
export function bucketPaths(paths: unknown, bucket = NOTES_BUCKET): string[] {
  if (!Array.isArray(paths)) return [];
  const clean = paths
    .filter((p): p is string => typeof p === 'string')
    .map((p) => p.replace(/^\/+/, '').replace(new RegExp(`^${bucket}/`), ''))
    .filter((p) => p && !p.split('/').includes('..'));
  return [...new Set(clean)];
}

/** Parent ids from the database's answer; only real ids, so a folder sweep can never reach the whole bucket. */
export const elderIds = (ids: unknown): string[] => (Array.isArray(ids) ? [...new Set(ids.filter((i): i is string => typeof i === 'string' && UUID.test(i)))] : []);
