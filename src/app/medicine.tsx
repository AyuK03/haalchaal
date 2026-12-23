import { router, useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Ring } from '../../modules/haalchaal-ring';
import { spokenReminder } from '@/medicine/plan';
import { recordMedicineOutcomes } from '@/sync/device';
import { Button, Card, Screen } from '@/ui/components';
import { playSound } from '@/ui/sounds';
import { display } from '@/ui/time';
import { density, fonts, palette, space } from '@/ui/tokens';
import { speakHindi } from '@/voice/hindi';
import { useHush } from '@/ui/music';

const P = density.parent;

const DONE_TEXT = {
  taken: 'बहुत अच्छा! दवा ले ली।',
  later: 'ठीक है। 10 मिनट बाद फिर याद दिलाऊँगी।',
  missed: 'ठीक है। परिवार को बता दिया है।',
} as const;

/** The medicine reminder, opened by its alarm: the medicines exactly as the family wrote them. */
export default function MedicineScreen() {
  useHush(); // a ring must be heard alone
  const { slot, time } = useLocalSearchParams<{ slot?: string; time?: string }>();
  const [lines] = useState(() => (time ? (Ring?.getMedicineReminders()[time]?.split('\n') ?? []) : []));
  const [done, setDone] = useState<keyof typeof DONE_TEXT | null>(null);

  // The screen is open: stop the ringing and read the medicines aloud, once.
  useEffect(() => {
    Ring?.quietMedicine();
    speakHindi(spokenReminder(lines));
    return () => {
      Speech.stop();
      Ring?.releaseLockScreen();
    };
  }, [lines]);

  const finish = (outcome: keyof typeof DONE_TEXT) => {
    Speech.stop();
    setDone(outcome);
    speakHindi(DONE_TEXT[outcome]);
    void recordMedicineOutcomes();
  };

  const taken = () => {
    if (slot) Ring?.medicineTaken(slot);
    playSound('success', 0.7);
    finish('taken');
  };

  const later = () => {
    const outcome = slot && Ring ? Ring.medicineLater(slot) : 'later';
    finish(outcome === 'missed' ? 'missed' : outcome === 'taken' ? 'taken' : 'later');
  };

  const home = () => router.replace('/parent');
  const at = time ? display(time) : null;

  return (
    <Screen style={{ gap: P.gap }}>
      <Text accessibilityRole="header" style={styles.title}>
        दवा का समय
      </Text>
      <Text style={styles.sub}>Medicine time{at ? ` · ${at.hi} ${at.clock}` : ''}</Text>

      <Card tone="sand" style={{ gap: space.md }}>
        {lines.length ? (
          lines.map((line, i) => (
            <Text key={i} style={styles.line}>
              {line}
            </Text>
          ))
        ) : (
          <Text style={styles.line}>अपनी दवा ले लें · Please take your medicine</Text>
        )}
      </Card>

      <View style={{ flex: 1 }} />
      {done ? (
        <>
          <Card tone={done === 'taken' ? 'leaf' : 'surface'}>
            <Text style={styles.done}>{DONE_TEXT[done]}</Text>
          </Card>
          <Button mode="parent" variant="primary" label="ठीक है · OK" hint="Back to the home screen" onPress={home} />
        </>
      ) : (
        <View style={{ gap: space.md }}>
          <Button mode="parent" variant="answer" label="ले ली · Taken" hint="I have taken these medicines" onPress={taken} style={{ minHeight: 96 }} />
          <Button mode="parent" variant="quiet" label="बाद में · Later" hint="Remind me again in 10 minutes" onPress={later} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.extrabold, fontSize: P.display, lineHeight: P.display * 1.25, color: palette.ink, marginTop: space.lg },
  sub: { fontFamily: fonts.semibold, fontSize: P.body, lineHeight: P.body * 1.3, color: palette.inkSoft },
  line: { fontFamily: fonts.bold, fontSize: P.lead, lineHeight: P.lead * 1.35, color: palette.ink },
  done: { fontFamily: fonts.bold, fontSize: P.body, lineHeight: P.body * P.lineHeight, color: palette.ink },
});
