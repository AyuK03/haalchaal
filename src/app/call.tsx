import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Phone } from 'lucide-react-native';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { Ring } from '../../modules/haalchaal-ring';
import { Button, Screen } from '@/ui/components';
import { density, fonts, palette, space } from '@/ui/tokens';
import { useHush } from '@/ui/music';

const P = density.parent;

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
      <View style={styles.avatarBox}>
        <Pulse />
        <View style={styles.avatar}>
          <Phone color={palette.surface} size={76} strokeWidth={1.8} />
        </View>
      </View>
      <Text accessibilityRole="header" style={styles.name}>
        साथी
      </Text>
      <Text style={styles.sub}>का फ़ोन</Text>
      <View style={{ flex: 1 }} />
      <View style={{ alignSelf: 'stretch', gap: space.md }}>
        <Button mode="parent" variant="answer" label="बात करें" hint="Answer Saathi's call" icon={<Phone color={palette.white} size={32} />} onPress={answer} style={{ minHeight: 120 }} />
        <Pressable accessibilityRole="button" accessibilityHint="Not now" onPress={later} style={styles.later}>
          <Text style={styles.laterText}>बाद में</Text>
        </Pressable>
      </View>
      <Text style={styles.note}>साथी एक कंप्यूटर की आवाज़ है, जिसे आपके परिवार ने रखा है।</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', paddingTop: space.xxl },
  later: { minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  laterText: { fontFamily: fonts.semibold, fontSize: 22, color: palette.inkSoft, textDecorationLine: 'underline' },
  avatarBox: { width: 220, height: 220, marginTop: space.xl, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 220, height: 220, borderRadius: 110, borderWidth: 6, borderColor: palette.marigold },
  avatar: { width: 168, height: 168, borderRadius: 84, backgroundColor: palette.terracotta, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: fonts.extrabold, fontSize: 52, lineHeight: 64, color: palette.ink, marginTop: space.lg },
  sub: { fontFamily: fonts.medium, fontSize: 26, lineHeight: 36, color: palette.inkSoft },
  note: { fontFamily: fonts.regular, fontSize: 18, lineHeight: 26, color: palette.inkSoft, textAlign: 'center' },
  orb: { width: 156, height: 156, borderRadius: 78, alignItems: 'center', justifyContent: 'center', marginTop: space.lg },
  state: { fontFamily: fonts.bold, fontSize: P.title - 4, color: palette.ink },
  speaker: { fontFamily: fonts.bold, fontSize: 16, color: palette.terracotta, letterSpacing: 0.5 },
});
