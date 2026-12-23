import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Ring } from '../../modules/haalchaal-ring';
import { Body, Button, Screen } from '@/ui/components';
import { density, fonts, palette, space } from '@/ui/tokens';
import { useHush } from '@/ui/music';

const P = density.parent;

function SaathiMark({ size = 92 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 92 92" fill="none" stroke={palette.surface} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M46 14c6 9 6 17 0 24c-6-7-6-15 0-24z" />
      <Path d="M22 52h48c0 12-11 22-24 22s-24-10-24-22z" />
      <Path d="M30 52c0-6 7-10 16-10s16 4 16 10" />
    </Svg>
  );
}

/** Two rings pulsing outwards, still when the phone asks for reduced motion. */
function Pulse() {
  const [a] = useState(() => new Animated.Value(0));
  const [still, setStill] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 2400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [a, still]);
  const ring = (offset: number) => {
    const t = Animated.modulo(Animated.add(a, offset), 1);
    return {
      opacity: still ? 0.25 : t.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
      transform: [{ scale: still ? 1.05 : t.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.2] }) }],
    };
  };
  return (
    <>
      <Animated.View style={[styles.ring, ring(0)]} />
      <Animated.View style={[styles.ring, ring(0.5)]} />
    </>
  );
}

// Set when the call goes on into the conversation, which then keeps the screen over the lock screen.
let continuing = false;

/** Records the answer (which also stops the ring) and opens the conversation, where Saathi speaks first. */
function startCall(slot?: string) {
  if (slot) Ring?.markOutcome(slot, 'answered');
  continuing = true;
  router.replace({ pathname: '/talk', params: { from: 'call', ...(slot ? { slot } : {}) } });
}

// Tapping Answer, or the notification itself, already means "yes": skip the ringing screen.
const ANSWERED_SOURCES = new Set(['answer', 'notification']);

export default function CallScreen() {
  useHush(); // a ring must be heard alone
  const { slot, source } = useLocalSearchParams<{ slot?: string; source?: string }>();
  const answeredAlready = !!source && ANSWERED_SOURCES.has(source);

  useEffect(
    () => () => {
      if (!continuing) Ring?.releaseLockScreen();
      continuing = false;
    },
    [],
  );

  useEffect(() => {
    if (answeredAlready) startCall(slot);
  }, [answeredAlready, slot]);

  const answer = () => startCall(slot);

  const later = () => {
    if (slot) Ring?.markOutcome(slot, 'declined');
    router.replace('/');
  };

  // Answered from the notification: the conversation opens straight away.
  if (answeredAlready) return <Screen scroll={false}>{null}</Screen>;

  return (
    <Screen scroll={false} style={styles.center}>
      <Text style={styles.kicker}>आने वाला कॉल · Incoming call</Text>
      <View style={styles.avatarBox}>
        <Pulse />
        <View style={styles.avatar}>
          <SaathiMark />
        </View>
      </View>
      <Text accessibilityRole="header" style={styles.name}>
        साथी
      </Text>
      <Text style={styles.sub}>आपका रोज़ का हालचाल</Text>
      {source ? <Body soft>{slot ? `Call for ${slot.replace('T', ' ')}` : null}</Body> : null}
      <View style={{ flex: 1 }} />
      <View style={{ alignSelf: 'stretch', gap: space.md }}>
        <Button mode="parent" variant="answer" label="बात करें" hint="Answer Saathi's call" onPress={answer} />
        <Button mode="parent" variant="quiet" label="बाद में" hint="Not now" onPress={later} />
      </View>
      <Text style={styles.note}>साथी एक कंप्यूटर की आवाज़ है, जिसे आपके परिवार ने रखा है।</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', paddingTop: space.xxl },
  kicker: { fontFamily: fonts.semibold, fontSize: 20, color: palette.inkSoft },
  avatarBox: { width: 220, height: 220, marginTop: space.xl, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 220, height: 220, borderRadius: 110, borderWidth: 6, borderColor: palette.marigold },
  avatar: { width: 168, height: 168, borderRadius: 84, backgroundColor: palette.terracotta, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: fonts.extrabold, fontSize: 52, lineHeight: 64, color: palette.ink, marginTop: space.lg },
  sub: { fontFamily: fonts.medium, fontSize: 26, lineHeight: 36, color: palette.inkSoft },
  note: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: palette.inkSoft, textAlign: 'center' },
  orb: { width: 156, height: 156, borderRadius: 78, alignItems: 'center', justifyContent: 'center', marginTop: space.lg },
  state: { fontFamily: fonts.bold, fontSize: P.title - 4, color: palette.ink },
  speaker: { fontFamily: fonts.bold, fontSize: 16, color: palette.terracotta, letterSpacing: 0.5 },
});
