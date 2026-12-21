import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { loadFamilyDay, type FamilyState } from './load';

/** The family's day, reloaded each time the screen comes into view. Errors fall back to "empty". */
export function useFamily(): FamilyState {
  const [state, setState] = useState<FamilyState>({ kind: 'loading' });
  useFocusEffect(
    useCallback(() => {
      loadFamilyDay()
        .then(setState)
        .catch(() => setState({ kind: 'empty', addressAs: 'Your parent', help: null, medicines: null, alerts: [] }));
    }, []),
  );
  return state;
}
