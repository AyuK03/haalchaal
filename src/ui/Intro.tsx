import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';

import { layers, SCENE_BG } from './introScene';
import { fonts, palette } from './tokens';

const HOLD_MS = 2400; // how long the scene plays before the app appears
const ease = Easing.inOut(Easing.sin);

/** Loops between two values forever, starting from the first. */
const swing = (from: number, to: number, ms: number) => withRepeat(withSequence(withTiming(to, { duration: ms, easing: ease }), withTiming(from, { duration: ms, easing: ease })), -1);

/**
 * The opening scene: it continues the splash image (same drawing, same orange), then
 * the chair rocks, the sun glows, the leaves sway and the name rises. Tap to skip;
 * with "reduce motion" on it stays still and is shorter.
 */
export function Intro({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const box = Math.min(width * 0.74, height * 0.5, 420);
  const [still, setStill] = useState<boolean | null>(null);

  const zoom = useSharedValue(0.62); // the splash draws the arch smaller: grow from there
  const float = useSharedValue(0);
  const rock = useSharedValue(0);
  const sway = useSharedValue(0);
  const sun = useSharedValue(1);
  const sunRise = useSharedValue(24);
  const words = useSharedValue(0);
  const fade = useSharedValue(1);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setStill)
      .catch(() => setStill(false));
  }, []);

  useEffect(() => {
    if (still === null) return;
    const finish = () => {
      fade.set(withTiming(0, { duration: 420 }, (done) => done && runOnJS(onDone)()));
    };
    if (still) {
      zoom.set(1);
      sunRise.set(0);
      words.set(1);
      const t = setTimeout(finish, 900);
      return () => clearTimeout(t);
    }
    zoom.set(withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));
    float.set(swing(0, -8, 1500));
    rock.set(withSequence(withTiming(-4, { duration: 500, easing: ease }), swing(-4, 3.5, 800)));
    sway.set(swing(-1.2, 1.2, 1300));
    sunRise.set(withTiming(0, { duration: 1100, easing: Easing.out(Easing.cubic) }));
    sun.set(withDelay(600, swing(1, 1.06, 900)));
    words.set(withDelay(550, withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) })));
    const t = setTimeout(finish, HOLD_MS);
    return () => clearTimeout(t);
  }, [still, onDone, fade, zoom, float, rock, sway, sun, sunRise, words]);

  const sceneStyle = useAnimatedStyle(() => ({ transform: [{ translateY: float.value }, { scale: zoom.value }] }));
  const chairStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rock.value}deg` }] }));
  const treeStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sway.value}deg` }] }));
  const sunStyle = useAnimatedStyle(() => ({ transform: [{ translateY: sunRise.value }, { scale: sun.value }] }));
  const wordsStyle = useAnimatedStyle(() => ({ opacity: words.value, transform: [{ translateY: (1 - words.value) * 16 }] }));
  const rootStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  const layer = (xml: string, style?: object, origin?: string) => (
    <Animated.View style={[StyleSheet.absoluteFill, origin ? { transformOrigin: origin } : null, style]}>
      <SvgXml xml={xml} width={box} height={box} />
    </Animated.View>
  );

  return (
    <Animated.View style={[styles.root, rootStyle]} accessibilityLabel="HaalChaal is opening" accessibilityRole="image">
      <Pressable style={styles.center} onPress={() => fade.set(withTiming(0, { duration: 200 }, (done) => done && runOnJS(onDone)()))}>
        <Animated.View style={[{ width: box, height: box }, sceneStyle]}>
          {layer(layers.sky)}
          {/* the sun rises and glows about its own centre (612, 392) */}
          {layer(layers.sun, sunStyle, '59.8% 38.3%')}
          {layer(layers.middle)}
          {/* the tree sways from where its trunk enters (112, 540) */}
          {layer(layers.tree, treeStyle, '10.9% 52.7%')}
          {/* the chair rocks on its rockers (480, 836) */}
          {layer(layers.chair, chairStyle, '46.9% 81.6%')}
          {layer(layers.frame)}
        </Animated.View>
        <Animated.View style={[styles.words, wordsStyle]}>
          <Text style={styles.brand}>हालचाल</Text>
          <Text style={styles.tagline}>रोज़ की बात, अपनों के साथ</Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: SCENE_BG, zIndex: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  words: { alignItems: 'center', marginTop: 20 },
  brand: { fontFamily: fonts.extrabold, fontSize: 52, lineHeight: 68, color: palette.white },
  tagline: { fontFamily: fonts.bold, fontSize: 20, color: palette.white, opacity: 0.92 },
});
