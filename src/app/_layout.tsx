import {
  Mukta_400Regular,
  Mukta_500Medium,
  Mukta_600SemiBold,
  Mukta_700Bold,
  Mukta_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/mukta';
import { Kalam_700Bold } from '@expo-google-fonts/kalam';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { Ring } from '../../modules/haalchaal-ring';
import { refreshCare, watchCare } from '@/medicine/sync';
import { reportDevice } from '@/push/device';
import { registerPush } from '@/push/family';
import { recordMedicineOutcomes, recordRingOutcomes, syncNow } from '@/sync/device';
import { Intro } from '@/ui/Intro';
import { startMusic, useHush } from '@/ui/music';
import { MusicToggle } from '@/ui/MusicToggle';
import { palette } from '@/ui/tokens';
import { hindiVoice } from '@/voice/hindi';

SplashScreen.preventAutoHideAsync();

const INTRO_KEY = 'haalchaal.introSeen';

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Mukta_400Regular,
    Mukta_500Medium,
    Mukta_600SemiBold,
    Mukta_700Bold,
    Mukta_800ExtraBold,
    Kalam_700Bold,
  });

  // The opening scene plays once, on the very first launch, and never when a ring, a
  // medicine reminder or the home-screen card opened the app: those never wait.
  const pathname = usePathname();
  const [wantsIntro] = useState(() => !['/call', '/medicine', '/saathi'].some((p) => pathname.startsWith(p)));
  const [introSeen, setIntroSeen] = useState<boolean | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(INTRO_KEY)
      .then((v) => setIntroSeen(v === '1'))
      .catch(() => setIntroSeen(true));
  }, []);
  const intro = wantsIntro && introSeen === false;
  const endIntro = useCallback(() => {
    setIntroSeen(true);
    void AsyncStorage.setItem(INTRO_KEY, '1').catch(() => {});
  }, []);
  const deciding = wantsIntro && introSeen === null;
  useHush(intro || deciding || !(loaded || error)); // the opening scene has its own sound; nothing plays before a ring's screen is up
  useEffect(() => startMusic(), []);

  // With the opening scene, the launch screen stays until the scene is drawn (onShown),
  // so the hand-over is seamless; never longer than 3 s. Without it, when fonts are ready.
  const hideSplash = useCallback(() => void SplashScreen.hideAsync().catch(() => {}), []);
  useEffect(() => {
    if (!(loaded || error) || deciding) return;
    if (!intro) return hideSplash();
    const t = setTimeout(hideSplash, 3000);
    return () => clearTimeout(t);
  }, [loaded, error, intro, deciding, hideSplash]);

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
    // Anything queued offline (a Help alert, a summary) tries again every minute while the app is open.
    const retry = setInterval(() => void syncNow(), 60_000);
    const unwatch = watchCare();
    return () => {
      sub.remove();
      clearInterval(retry);
      unwatch();
    };
  }, []);

  // Font failure must not block the app: system fonts still render Devanagari.
  if ((!loaded && !error) || deciding) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.paper } }} />
      {intro ? <Intro onDone={endIntro} onShown={hideSplash} /> : <MusicToggle />}
    </>
  );
}
