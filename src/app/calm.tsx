import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { Body, Button, Screen, Title } from '@/ui/components';
import { density, fonts, palette, space } from '@/ui/tokens';
import { speakHindi } from '@/voice/hindi';

// "एक मिनट आराम": breathe with a circle, in for 4 seconds and out for 6 (a longer
// out-breath slows the heart), six times, over the calm music. Words only on screen
// after the first line, so the music stays.

const P = density.parent;
const IN_MS = 4000;
const OUT_MS = 6000;
const ROUNDS = 6;
const CYCLE = IN_MS + OUT_MS;

const leave = () => {
  Speech.stop();
  if (router.canGoBack()) router.back();
  else router.replace('/play');
};

export default function Calm() {
  const [phase, setPhase] = useState<'idle' | 'ready' | 'running' | 'done'>('idle');
  const [round, setRound] = useState(1);
  const [breathingIn, setBreathingIn] = useState(true);
  const size = useSharedValue(0.55);
  const running = phase === 'running';

  useEffect(() => {
    if (!running) return;
    size.set(withRepeat(withSequence(withTiming(1, { duration: IN_MS, easing: Easing.inOut(Easing.sin) }), withTiming(0.55, { duration: OUT_MS, easing: Easing.inOut(Easing.sin) })), ROUNDS));
    // The words follow the circle: counted from the clock, so a busy phone cannot drift them.
    const start = Date.now();
    const tick = setInterval(() => {
      const t = Date.now() - start;
      if (t >= CYCLE * ROUNDS) {
        setPhase('done');
        speakHindi('बहुत अच्छे। अब आप कैसा महसूस कर रहे हैं?');
        return;
      }
      setBreathingIn(t % CYCLE < IN_MS);
      setRound(1 + Math.floor(t / CYCLE));
    }, 200);
    return () => {
      clearInterval(tick);
      cancelAnimation(size);
    };
  }, [running, size]);

  useEffect(() => () => void Speech.stop(), []);

  const circle = useAnimatedStyle(() => ({ transform: [{ scale: size.get() }], opacity: 0.55 + 0.45 * size.get() }));
  const halo = useAnimatedStyle(() => ({ transform: [{ scale: 0.2 + size.get() }], opacity: 0.25 * size.get() }));

  const begin = () => {
    setPhase('ready');
    setRound(1);
    setBreathingIn(true);
    const go = () => setPhase('running');
    speakHindi('एक मिनट आराम करते हैं। गोला बड़ा हो, तो साँस अंदर लीजिए; छोटा हो, तो धीरे-धीरे बाहर छोड़िए।', { onDone: go, onError: go });
  };

  const words = { idle: 'तैयार?', ready: 'तैयार हो जाइए…', done: 'बहुत अच्छे', running: breathingIn ? 'साँस अंदर…' : 'धीरे-धीरे बाहर…' }[phase];

  return (
    <Screen style={{ gap: P.gap }}>
      <Title mode="parent">एक मिनट आराम</Title>
      <Body mode="parent" soft>
        गोले के साथ धीरे-धीरे साँस लीजिए
      </Body>
      <View style={styles.stage} accessible accessibilityLiveRegion="polite" accessibilityLabel={words}>
        <Animated.View style={[styles.halo, halo]} />
        <Animated.View style={[styles.circle, circle]} />
        <Text style={styles.words}>{words}</Text>
        {running ? <Text style={styles.count}>{`${round} / ${ROUNDS}`}</Text> : null}
      </View>
      {phase === 'idle' || phase === 'done' ? (
        <Button mode="parent" variant="secondary" label={phase === 'done' ? 'फिर से' : 'शुरू करें'} hint="One minute of slow breathing" onPress={begin} />
      ) : null}
      <View style={{ flex: 1 }} />
      <Button mode="parent" variant="quiet" label="वापस · Back" onPress={leave} />
    </Screen>
  );
}

const CIRCLE = 240;

const styles = StyleSheet.create({
  stage: { height: CIRCLE + 80, alignItems: 'center', justifyContent: 'center' },
  circle: { position: 'absolute', width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, backgroundColor: palette.peacockSoft, borderWidth: 3, borderColor: palette.peacock },
  halo: { position: 'absolute', width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, backgroundColor: palette.peacock },
  words: { fontFamily: fonts.bold, fontSize: P.title, lineHeight: P.title * 1.3, color: palette.ink, textAlign: 'center', paddingHorizontal: space.lg },
  count: { position: 'absolute', bottom: 0, fontFamily: fonts.semibold, fontSize: P.caption, color: palette.inkSoft },
});
