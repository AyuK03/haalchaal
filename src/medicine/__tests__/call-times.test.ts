import AsyncStorage from '@react-native-async-storage/async-storage';

import { applyCallTimes } from '../sync';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
    clear: async () => store.clear(),
  };
});
jest.mock('../../backend/client', () => ({ supabase: {} }));
jest.mock('../../backend/profile', () => ({}));
jest.mock('../../../modules/haalchaal-ring', () => ({ Ring: null }));

describe('family-set call times', () => {
  beforeEach(() => AsyncStorage.clear());

  it('only remembers on the first look, then applies each change the family makes, once', async () => {
    const ring = { setDailyTimes: jest.fn() };
    expect(await applyCallTimes(['10:30'], ring)).toBe(false);
    expect(ring.setDailyTimes).not.toHaveBeenCalled();
    expect(await applyCallTimes(['19:00', '09:00'], ring)).toBe(true);
    expect(ring.setDailyTimes).toHaveBeenCalledWith(['09:00', '19:00']);
    expect(await applyCallTimes(['09:00', '19:00'], ring)).toBe(false);
    expect(ring.setDailyTimes).toHaveBeenCalledTimes(1);
  });
});
