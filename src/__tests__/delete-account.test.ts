import { bucketPaths, elderIds, validateDeleteRequest } from '../../supabase/functions/_shared/delete-account';

describe('delete-account requests', () => {
  it('accepts deleting your account, or a parent by id', () => {
    expect(validateDeleteRequest({ scope: 'account' })).toEqual({ ok: true, request: { scope: 'account' } });
    const id = '00000000-0000-0000-0000-0000000000e1';
    expect(validateDeleteRequest({ scope: 'elder', elder_id: id })).toEqual({ ok: true, request: { scope: 'elder', elderId: id } });
  });

  it('refuses anything else', () => {
    expect(validateDeleteRequest(null).ok).toBe(false);
    expect(validateDeleteRequest({ scope: 'everything' }).ok).toBe(false);
    expect(validateDeleteRequest({ scope: 'elder' }).ok).toBe(false);
    expect(validateDeleteRequest({ scope: 'elder', elder_id: "x' or 1=1" }).ok).toBe(false);
  });

  it('keeps voice-note paths inside the notes bucket', () => {
    expect(bucketPaths(['notes/e1/a.m4a', 'e1/a.m4a', '/e1/b.m4a', '../secrets', 'e1/../../x', 7, ''])).toEqual(['e1/a.m4a', 'e1/b.m4a']);
    expect(bucketPaths(null)).toEqual([]);
  });
});

describe('the parents whose folders are emptied', () => {
  it('keeps only real ids, once each, so a sweep never reaches the whole bucket', () => {
    const id = '00000000-0000-0000-0000-0000000001e1';
    expect(elderIds([id, id, '', '..', '*', 7, null])).toEqual([id]);
    expect(elderIds('x')).toEqual([]);
  });

  it('cleans photo paths too', () => {
    expect(bucketPaths(['photos/a/b.jpg', 'a/../c.jpg'], 'photos')).toEqual(['a/b.jpg']);
  });
});
