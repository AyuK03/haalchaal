import {
  Mukta_400Regular,
  Mukta_500Medium,
  Mukta_600SemiBold,
  Mukta_700Bold,
  Mukta_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/mukta';
import { Kalam_700Bold } from '@expo-google-fonts/kalam';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { Ring } from '../../modules/haalchaal-ring';
import { refreshCare, watchCare } from '@/medicine/sync';
import { reportDevice } from '@/push/device';
import { registerPush } from '@/push/family';
import { recordMedicineOutcomes, recordRingOutcomes } from '@/sync/device';
import { Intro } from '@/ui/Intro';
import { startMusic, useHush } from '@/ui/music';
import { MusicToggle } from '@/ui/MusicToggle';
import { palette } from '@/ui/tokens';
import { hindiVoice } from '@/voice/hindi';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Mukta_400Regular,
    Mukta_500Medium,
    Mukta_600SemiBold,
    Mukta_700Bold,
    Mukta_800ExtraBold,
    Kalam_700Bold,
  });

  // The opening scene, except when a daily call or a medicine reminder opened the app: a ring never waits.
  const pathname = usePathname();
  const [intro, setIntro] = useState(() => !pathname.startsWith('/call') && !pathname.startsWith('/medicine'));
  const endIntro = useCallback(() => setIntro(false), []);
  useHush(intro); // the opening scene has its own sound
  useEffect(() => startMusic(), []);

  // With the opening scene, the launch screen stays until the scene is drawn (onShown),
  // so the hand-over is seamless; never longer than 3 s. Without it, when fonts are ready.
  const hideSplash = useCallback(() => void SplashScreen.hideAsync().catch(() => {}), []);
  useEffect(() => {
    if (!(loaded || error)) return;
    if (!intro) return hideSplash();
    const t = setTimeout(hideSplash, 3000);
    return () => clearTimeout(t);
  }, [loaded, error, intro, hideSplash]);

  // Opening the app always re-arms the daily calls (a swipe-away can cancel them).
  useEffect(() => {
    Ring?.rearm();
    void hindiVoice(); // look up the Hindi voice early so the first line has no delay
    // Missed rings and medicine outcomes go to the family; anything saved offline uploads now.
    // The family's profile changes (medicine times) come down on every wake, and live while open.
    const wake = () => {
      void recordRingOutcomes();
      void recordMedicineOutcomes();
      // Family-set call times first, then the server learns what is armed (for the backup ring).
      void refreshCare().then(() => reportDevice());
      void registerPush();
    };
    wake();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && wake());
    const unwatch = watchCare();
    return () => {
      sub.remove();
      unwatch();
    };
  }, []);

  // Font failure must not block the app: system fonts still render Devanagari.
  if (!loaded && !error) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.paper } }} />
      {intro ? <Intro onDone={endIntro} onShown={hideSplash} /> : <MusicToggle />}
    </>
  );
}
