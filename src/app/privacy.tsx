import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PRIVACY_HINDI, PRIVACY_SECTIONS, PRIVACY_UPDATED } from '@/trust/privacy';
import { Body, Button, Card, Label, Screen, Title } from '@/ui/components';
import { density, fonts, palette, space } from '@/ui/tokens';
import { speakHindi } from '@/voice/hindi';

const F = density.family;
const P = density.parent;

/** The privacy policy, for the parent (the Hindi summary, which can be heard) and the family (the details). */
export default function Privacy() {
  useEffect(() => () => void Speech.stop(), []);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen style={{ maxWidth: 820 }}>
      <Title>Privacy · निजता</Title>
      <Card tone="peacock" style={{ gap: space.sm }}>
        {PRIVACY_HINDI.map((line) => (
          <Text key={line} style={styles.hindi}>
            {line}
          </Text>
        ))}
        <Button label="सुनिए · Listen" variant="secondary" onPress={() => speakHindi(PRIVACY_HINDI.join(' '))} />
      </Card>

      {PRIVACY_SECTIONS.map((s) => (
        <View key={s.heading} style={{ gap: space.xs }}>
          <Label style={{ color: palette.terracotta }}>{s.heading}</Label>
          {s.points.map((p) => (
            <View key={p} style={styles.point}>
              <View style={styles.dot} />
              <Body style={{ flex: 1 }}>{p}</Body>
            </View>
          ))}
        </View>
      ))}
      <Body soft>{`Last updated ${PRIVACY_UPDATED}.`}</Body>
      <Button label="वापस · Back" variant="quiet" onPress={back} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hindi: { fontFamily: fonts.semibold, fontSize: P.body, lineHeight: P.body * P.lineHeight, color: palette.ink },
  point: { flexDirection: 'row', gap: space.sm },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: palette.terracotta, marginTop: (F.body * F.lineHeight - 7) / 2 },
});
