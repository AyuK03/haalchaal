import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';

import { callStates, palette, type CallState } from './tokens';

const ease = Easing.inOut(Easing.sin);

/**
 * The calm circle at the centre of a call. Its colour says who has the turn; it breathes while
 * Saathi speaks or thinks and swells with the parent's voice while she listens. Still under reduce motion.
 * Tapping it is the hands-free fallback: interrupt Saathi, finish speaking, or start again.
 */
export function CallOrb({ state, level, label, hint, onPress }: { state: CallState | 'waiting'; level: SharedValue<number>; label: string; hint?: string; onPress?: () => void }) {
  const still = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (still) return pulse.set(1);
    if (state === 'speaking') pulse.set(withRepeat(withSequence(withTiming(1.07, { duration: 700, easing: ease }), withTiming(1, { duration: 700, easing: ease })), -1));
    else if (state === 'thinking') pulse.set(withRepeat(withSequence(withTiming(0.93, { duration: 1100, easing: ease }), withTiming(1, { duration: 1100, easing: ease })), -1));
    else pulse.set(withTiming(1, { duration: 300 }));
  }, [state, still, pulse]);

  const grow = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() * (still ? 1 : 1 + level.get() * 0.22) }] }));
  const color = state === 'waiting' ? palette.sandDeep : callStates[state].color;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} disabled={!onPress} onPress={onPress} style={styles.hit}>
      <Animated.View style={[styles.halo, { backgroundColor: color }, grow]} />
      <Animated.View style={[styles.core, { backgroundColor: color }]} />
    </Pressable>
  );
}

const SIZE = 168;

const styles = StyleSheet.create({
  hit: { width: SIZE + 48, height: SIZE + 48, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  halo: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, opacity: 0.25 },
  core: { width: SIZE * 0.62, height: SIZE * 0.62, borderRadius: SIZE * 0.31 },
});
