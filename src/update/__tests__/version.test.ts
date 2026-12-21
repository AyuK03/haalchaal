import { isNewer } from '../version';

describe('isNewer', () => {
  it('orders test builds by number, not as text', () => {
    expect(isNewer('ring-test-30', 'ring-test-29')).toBe(true);
    expect(isNewer('ring-test-100', 'ring-test-99')).toBe(true);
    expect(isNewer('ring-test-29', 'ring-test-30')).toBe(false);
    expect(isNewer('ring-test-30', 'ring-test-30')).toBe(false);
  });
  it('orders launch versions part by part', () => {
    expect(isNewer('v1.0.1', 'v1.0.0')).toBe(true);
    expect(isNewer('v1.10.0', 'v1.9.9')).toBe(true);
    expect(isNewer('v2.0.0', 'v10.0.0')).toBe(false);
    expect(isNewer('v1.0.0', 'v1.0.0')).toBe(false);
  });
  it('puts every launch version after every test build', () => {
    expect(isNewer('v1.0.0', 'ring-test-99')).toBe(true);
    expect(isNewer('ring-test-99', 'v1.0.0')).toBe(false);
  });
  it('never offers an update when either tag is unknown', () => {
    expect(isNewer('ring-test-30', 'main')).toBe(false);
    expect(isNewer('ring-test-30', undefined)).toBe(false);
    expect(isNewer(null, 'ring-test-29')).toBe(false);
    expect(isNewer('v1.0.0-beta', 'v0.9.0')).toBe(false);
  });
});
