import { Redirect, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';

import { pairedElderId } from '../backend/pairing';
import { needsConsent } from './consent';
import { readConsent, syncConsent } from './phone';

export type ConsentGateState = 'loading' | 'needed' | 'ok';

async function check(): Promise<ConsentGateState> {
  if (!(await pairedElderId())) return 'ok'; // the demo, or a phone not linked to a family
  void syncConsent();
  return needsConsent(await readConsent()) ? 'needed' : 'ok';
}

/** Whether the parent has agreed to Saathi on this phone; checked again each time the screen is shown. */
export function useConsentGate(): ConsentGateState {
  const [state, setState] = useState<ConsentGateState>('loading');
  useFocusEffect(
    useCallback(() => {
      let live = true;
      check()
        .then((s) => live && setState(s))
        .catch(() => live && setState('needed'));
      return () => {
        live = false;
      };
    }, []),
  );
  return state;
}

/** Shows its children only after the parent's yes; otherwise opens the consent screen. */
export function ConsentGate({ children }: { children: ReactNode }) {
  const state = useConsentGate();
  if (state === 'needed') return <Redirect href="/consent" />;
  return state === 'ok' ? children : null;
}
