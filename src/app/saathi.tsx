import { Redirect } from 'expo-router';

import { useConsentGate } from '@/trust/ConsentGate';
import { Screen } from '@/ui/components';

/**
 * Where Saathi's home-screen card leads (modules/haalchaal-ring SaathiWidget): straight
 * into a talk, unless the parent has not agreed to Saathi yet, then the consent screen.
 */
export default function FromHomeScreen() {
  const consent = useConsentGate();
  if (consent === 'loading') return <Screen>{null}</Screen>;
  return <Redirect href={consent === 'ok' ? '/talk' : '/consent'} />;
}
