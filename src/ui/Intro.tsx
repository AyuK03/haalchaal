import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';

import { extras, layers, PLANT_ORIGIN, SCENE_BG, SIP_ORIGIN, sparrowNeck, URLI_ORIGIN, WING2_ORIGIN } from './introScene';
import { playSound, stopSound } from './sounds';
import { fonts, palette } from './tokens';

const DRINK_MS = 2400; // one sip: the sparrow dips, drinks, looks up, waits
const DRINK_START = 1000;
const PREEN_MS = 3200; // the second sparrow, beside the bowl, preens: head back, a few nibbles, look up
const NECK = [sparrowNeck(0), sparrowNeck(1)];
const SIP_AT = 0.27; // the moment in a sip when the beak touches the water
const REFLECTION_BANDS = 8; // the name's reflection fades out over these thin bands
const BAND = 6;
const AMBIENCE_VOLUME = 0.4;
// Browsers block sound until the page is tapped, so on the web it starts from the Sound button.
const SOUND_AT_START = Platform.OS !== 'web';
// The Android launch screen draws the splash image 288 dp wide at the centre of the screen,
// with the arch filling 804/1620 of it: the scene starts exactly there, then grows and rises.
const SPLASH_ARCH_DP = 288 * (804 / 1620);
const ARCH_SHARE = 804 / 1024; // the arch's width within the scene box
const RISE = 100; // the name hangs below the scene; lifting by half its height centres the pair
const HOLD_MS = 7000; // the scene plays this long, then the app appears (Skip ends it sooner)
const ease = Easing.inOut(Easing.sin);
const out = Easing.out(Easing.cubic);

/** Loops between two values forever, starting from the first. */
const swing = (from: number, to: number, ms: number) =>
  withRepeat(withSequence(withTiming(to, { duration: ms, easing: ease }), withTiming(from, { duration: ms, easing: ease })), -1);
/** Runs 0 → 1 over ms, then starts again after a pause. */
const loop = (ms: number, pause = 0) =>
  withRepeat(withSequence(withTiming(1, { duration: ms, easing: Easing.linear }), withTiming(0, { duration: 0 }), withTiming(0, { duration: pause })), -1);

/**
 * The opening scene: it continues the splash image (same drawing, same orange). The chair
 * rocks, the sun rises and glows, birds cross the sky, the wind blows a leaf off the
 * swaying tree, and the name is written in. Skip ends it; with "reduce motion" on it
 * stays still and is short.
 */
export function Intro({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const box = Math.min(width * 0.74, height * 0.48, 420);
  const [still, setStill] = useState<boolean | null>(null);
  const soundOn = useRef(SOUND_AT_START);
  const [askSound, setAskSound] = useState(!SOUND_AT_START);

  const startZoom = Platform.OS === 'android' ? SPLASH_ARCH_DP / (box * ARCH_SHARE) : 0.9;
  const zoom = useSharedValue(startZoom);
  const rise = useSharedValue(0);
  const float = useSharedValue(0);
  const rock = useSharedValue(0);
  const sway = useSharedValue(0);
  const flutter = useSharedValue(0); // the potted plant, lighter and quicker than the tree
  const sun = useSharedValue(1);
  const sunRise = useSharedValue(24);
  const clouds = useSharedValue(0);
  const birds = useSharedValue(0);
  const flap = useSharedValue(0);
  const wind = useSharedValue(0);
  const leaf = useSharedValue(0);
  const dapple = useSharedValue(0);
  const ripple = useSharedValue(0);
  const drink = useSharedValue(0);
  const preen = useSharedValue(0);
  const glint = useSharedValue(0.5);
  const drift = useSharedValue(0);
  const shimmer = useSharedValue(0); // the name's reflection moves like water
  const write = useSharedValue(0); // the name is revealed left to right
  const wordW = useSharedValue(0);
  const line = useSharedValue(0);
  const breathe = useSharedValue(1);
  const tagline = useSharedValue(0);
  const fade = useSharedValue(1);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setStill)
      .catch(() => setStill(false));
  }, []);

  useEffect(() => {
    if (still === null) return;
    const finish = () => {
      stopSound('ambience');
      fade.set(withTiming(0, { duration: 600 }, (done) => done && runOnJS(onDone)()));
    };
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
    const stopAll = () => {
      timers.forEach(clearTimeout);
      stopSound('ambience');
    };
    if (still) {
      zoom.set(1);
      rise.set(1);
      sunRise.set(0);
      write.set(1);
      line.set(1);
      tagline.set(1);
      later(200, () => soundOn.current && playSound('chime', 0.45));
      later(1500, finish);
      return stopAll;
    }
    if (soundOn.current) playSound('ambience', AMBIENCE_VOLUME); // a quiet bed under the scene, not in front of it
    later(2300, () => soundOn.current && playSound('chime', 0.45)); // as the name finishes writing
    // hold the launch screen's pose for a beat, then grow and rise together
    zoom.set(withDelay(150, withTiming(1, { duration: 1000, easing: out })));
    rise.set(withDelay(150, withTiming(1, { duration: 1000, easing: out })));
    float.set(swing(0, -8, 1800));
    rock.set(withSequence(withTiming(-4, { duration: 600, easing: ease }), swing(-4, 3.5, 950)));
    sway.set(swing(-2, 2, 1100));
    flutter.set(withDelay(300, swing(-3.5, 3, 750)));
    sunRise.set(withTiming(0, { duration: 1600, easing: out }));
    sun.set(withDelay(900, swing(1, 1.07, 1100)));
    clouds.set(swing(0, 1, 4000));
    birds.set(withDelay(700, loop(5200, 600)));
    flap.set(loop(380));
    wind.set(withDelay(1200, loop(2400, 900)));
    leaf.set(withDelay(2000, loop(3800, 400)));
    dapple.set(swing(0, 1, 2600));
    ripple.set(withDelay(500, loop(2600)));
    drink.set(withDelay(DRINK_START, loop(DRINK_MS)));
    preen.set(withDelay(DRINK_START + 800, loop(PREEN_MS)));
    glint.set(swing(0.4, 1, 700));
    drift.set(loop(9000));
    shimmer.set(withDelay(2200, swing(0, 1, 1200)));
    write.set(withDelay(900, withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) })));
    line.set(withDelay(2200, withTiming(1, { duration: 900, easing: out })));
    breathe.set(withDelay(2400, swing(1, 1.035, 1400)));
    tagline.set(withDelay(2700, withTiming(1, { duration: 900, easing: out })));
    later(HOLD_MS, finish);
    return stopAll;
  }, [still, onDone, fade, zoom, rise, float, rock, sway, flutter, sun, sunRise, clouds, birds, flap, wind, leaf, dapple, ripple, drink, preen, glint, drift, shimmer, write, line, breathe, tagline]);

  const groupStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -RISE * rise.value }] }));
  const sceneStyle = useAnimatedStyle(() => ({ transform: [{ translateY: float.value }, { scale: zoom.value }] }));
  const chairStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rock.value}deg` }] }));
  const treeStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sway.value}deg` }] }));
  const plantStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${flutter.value}deg` }] }));
  const sunStyle = useAnimatedStyle(() => ({ transform: [{ translateY: sunRise.value }, { scale: sun.value }] }));
  const cloudStyle = useAnimatedStyle(() => ({ transform: [{ translateX: clouds.value * box * 0.06 }] }));
  // The flock crosses the sky, rising a little and bobbing; two wing poses alternate.
  const flockStyle = (wingsUp: boolean) => {
    'worklet';
    const b = birds.value;
    const shown = interpolate(b, [0, 0.08, 0.85, 1], [0, 1, 1, 0]);
    const pose = flap.value < 0.5 === wingsUp ? 1 : 0;
    return {
      opacity: shown * pose,
      transform: [{ translateX: interpolate(b, [0, 1], [-box * 0.15, box * 0.75]) }, { translateY: Math.sin(b * Math.PI * 3) * box * 0.02 - b * box * 0.05 }],
    };
  };
  const birdsUpStyle = useAnimatedStyle(() => flockStyle(true));
  const birdsDownStyle = useAnimatedStyle(() => flockStyle(false));
  const windStyle = useAnimatedStyle(() => ({
    opacity: interpolate(wind.value, [0, 0.25, 0.7, 1], [0, 0.9, 0.6, 0]),
    transform: [{ translateX: interpolate(wind.value, [0, 1], [-box * 0.3, box * 0.45]) }],
  }));
  const leafStyle = useAnimatedStyle(() => ({
    opacity: interpolate(leaf.value, [0, 0.1, 0.8, 1], [0, 1, 1, 0]),
    transform: [
      { translateX: leaf.value * box * 0.5 },
      { translateY: leaf.value * box * 0.36 + Math.sin(leaf.value * Math.PI * 4) * box * 0.025 },
      { rotate: `${leaf.value * 320}deg` },
    ],
  }));
  // Light through the leaves drifts and brightens on the floor.
  const dappleStyle = useAnimatedStyle(() => ({ opacity: 0.6 + dapple.value * 0.4, transform: [{ translateX: (dapple.value - 0.5) * box * 0.025 }] }));
  // Rings spread over the urli's water and fade; the sun's glint shimmers; the marigold floats round.
  const rippleStyle = (v: number) => {
    'worklet';
    return { opacity: interpolate(v, [0, 0.15, 1], [0, 0.9, 0]), transform: [{ scale: 0.15 + v * 0.85 }] };
  };
  const rippleOne = useAnimatedStyle(() => ({ ...rippleStyle(ripple.value), opacity: rippleStyle(ripple.value).opacity * 0.5 }));
  // The sparrow dips to drink, holds, looks up; each sip sends a ring from its beak.
  const drinkStyle = useAnimatedStyle(() => {
    const dip = interpolate(drink.value, [0, 0.12, 0.3, 0.42, 1], [0, 1, 1, 0, 0]);
    return { transform: [{ translateY: dip * box * 0.006 }, { rotate: `${dip * 70 * NECK[0].dir}deg` }] };
  });
  // Preening: the sparrow lifts its wing, turns its head to face it (a sideways turn, never
  // a spin), nibbles the feathers with small side-to-side movements, then settles.
  const preenStyle = useAnimatedStyle(() => {
    const t = preen.value;
    const flip = interpolate(t, [0, 0.1, 0.6, 0.7, 1], [1, -1, -1, 1, 1]);
    const back = interpolate(t, [0, 0.1, 0.6, 0.7, 1], [0, 1, 1, 0, 0]);
    const nibble = interpolate(t, [0.1, 0.18, 0.26, 0.34, 0.42, 0.5, 0.58], [0, 10, -8, 10, -6, 8, 0], 'clamp');
    return {
      transform: [
        { translateX: -NECK[1].dir * back * box * (12 / 1024) },
        { translateY: back * box * (3 / 1024) },
        { rotate: `${nibble}deg` },
        { scaleX: flip },
      ],
    };
  });
  const wingStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(preen.value, [0, 0.08, 0.62, 0.72, 1], [0, 1, 1, 0, 0]) * 28 * NECK[1].dir}deg` }],
  }));
  const sipStyle = useAnimatedStyle(() => rippleStyle(interpolate(drink.value, [SIP_AT, 0.95], [0, 1], 'clamp')));
  const glintStyle = useAnimatedStyle(() => ({ opacity: glint.value, transform: [{ scaleX: 0.8 + glint.value * 0.4 }] }));
  const marigoldStyle = useAnimatedStyle(() => {
    const a = drift.value * Math.PI * 2;
    return { transform: [{ translateX: Math.sin(a) * box * 0.03 }, { translateY: Math.cos(a) * box * 0.006 }] };
  });
  const reflectionStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: -1 }, { translateX: (shimmer.value - 0.5) * 4 }, { scaleX: 1 + shimmer.value * 0.025 }, { skewX: `${(shimmer.value - 0.5) * 6}deg` }],
  }));
  const curtainStyle = useAnimatedStyle(() => ({ transform: [{ translateX: write.value * (wordW.value + 24) }] }));
  const wordStyle = useAnimatedStyle(() => ({ opacity: write.value > 0 ? 1 : 0, transform: [{ scale: breathe.value }, { translateY: float.value * 0.4 }] }));
  const lineStyle = useAnimatedStyle(() => ({ width: line.value * wordW.value * 0.7, opacity: line.value }));
  const taglineStyle = useAnimatedStyle(() => ({ opacity: tagline.value, transform: [{ translateY: (1 - tagline.value) * 12 }] }));
  const rootStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  const layer = (xml: string, style?: object, origin?: string) => (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, origin ? { transformOrigin: origin } : null, style]}>
      <SvgXml xml={xml} width={box} height={box} />
    </Animated.View>
  );

  const turnSoundOn = () => {
    soundOn.current = true;
    setAskSound(false);
    playSound('ambience', AMBIENCE_VOLUME);
  };

  const skip = () => fade.set(withTiming(0, { duration: 250 }, (done) => done && runOnJS(onDone)()));

  return (
    <Animated.View style={[styles.root, rootStyle]}>
      <View style={styles.center} accessible accessibilityRole="image" accessibilityLabel="HaalChaal: a rocking chair on a courtyard at sunset">
        <Animated.View style={[{ width: box, height: box }, groupStyle]}>
          <Animated.View style={[StyleSheet.absoluteFill, sceneStyle]}>
          {layer(layers.sky)}
          {/* the sun rises and glows about its own centre (612, 392) */}
          {layer(layers.sun, sunStyle, '59.8% 38.3%')}
          {layer(extras.birdsUp, birdsUpStyle)}
          {layer(extras.birdsDown, birdsDownStyle)}
          {layer(layers.clouds, cloudStyle)}
          {layer(layers.middle)}
          {layer(layers.plant, plantStyle, PLANT_ORIGIN)}
          {layer(extras.dapples, dappleStyle)}
          {layer(extras.wind, windStyle)}
          {/* the tree sways from where its trunk enters (112, 540) */}
          {layer(layers.tree, treeStyle, '10.9% 52.7%')}
          {layer(extras.leaf, leafStyle, '33.5% 29.3%')}
          {/* the chair rocks on its rockers (480, 836) */}
          {layer(layers.chair, chairStyle, '46.9% 81.6%')}
          {layer(layers.urli)}
          {layer(extras.ripple, rippleOne, URLI_ORIGIN)}
          {layer(extras.sip, sipStyle, SIP_ORIGIN)}
          {layer(extras.glint, glintStyle, '66.4% 82.75%')}
          {layer(layers.marigold, marigoldStyle)}
          {layer(layers.sparrows)}
          {layer(layers.sparrowHead1, drinkStyle, NECK[0].origin)}
          {layer(layers.sparrowWing2, wingStyle, WING2_ORIGIN)}
          {layer(layers.sparrowHead2, preenStyle, NECK[1].origin)}
          {layer(layers.frame)}
          </Animated.View>

          {/* below the scene, without moving it: the scene stays where the launch screen put it */}
          <View style={[styles.below, { top: box + 18, left: -box, right: -box }]}>

        <Animated.View style={[styles.words, wordStyle]}>
          {/* the name is written in (a curtain the colour of the background slides off it),
              then rests on a waterline above its own rippling reflection */}
          <View style={styles.wordClip} onLayout={(e: LayoutChangeEvent) => wordW.set(e.nativeEvent.layout.width)}>
            <Text style={styles.brand}>हालचाल</Text>
            <Animated.View style={[styles.line, lineStyle]} />
            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {Array.from({ length: REFLECTION_BANDS }, (_, i) => (
                <View key={i} style={styles.band}>
                  <Animated.Text
                    style={[styles.brand, styles.reflection, { opacity: 0.3 * (1 - i / REFLECTION_BANDS) ** 1.6, marginTop: -8 - i * BAND }, reflectionStyle]}
                  >
                    हालचाल
                  </Animated.Text>
                </View>
              ))}
            </View>
            <Animated.View style={[styles.curtain, curtainStyle]} />
          </View>
        </Animated.View>
        <Animated.Text style={[styles.tagline, taglineStyle]}>रोज़ की बात, अपनों के साथ</Animated.Text>
          </View>
        </Animated.View>
      </View>

      {askSound ? (
        <Pressable onPress={turnSoundOn} accessibilityRole="button" accessibilityLabel="Turn sound on" style={({ pressed }) => [styles.sound, pressed && { opacity: 0.7 }]}>
          <Text style={styles.soundText}>🔊 आवाज़ · Sound on</Text>
        </Pressable>
      ) : null}

      <Pressable onPress={skip} accessibilityRole="button" accessibilityLabel="Skip" style={({ pressed }) => [styles.skip, pressed && { opacity: 0.7 }]}>
        <Text style={styles.skipText}>आगे बढ़ें · Skip ›</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: SCENE_BG, zIndex: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  below: { position: 'absolute', alignItems: 'center' },
  words: { alignItems: 'center' },
  wordClip: { overflow: 'hidden', paddingHorizontal: 8 },
  brand: { fontFamily: fonts.wordmark, fontSize: 62, lineHeight: 92, color: palette.white, textAlign: 'center' },
  band: { height: BAND, overflow: 'hidden' },
  // flipped about its middle, the letters' feet land just under the waterline; a soft glow blurs the edges
  reflection: { textShadowColor: palette.white, textShadowRadius: 8, textShadowOffset: { width: 0, height: 0 } },
  curtain: { position: 'absolute', top: 0, bottom: 0, left: 0, right: -24, backgroundColor: SCENE_BG },
  line: { height: 3, borderRadius: 2, backgroundColor: palette.marigoldSoft, alignSelf: 'center', marginTop: -10 },
  tagline: { fontFamily: fonts.bold, fontSize: 20, color: palette.white, marginTop: 18 },
  skip: {
    position: 'absolute',
    bottom: 40,
    alignSelf: 'center',
    paddingHorizontal: 26,
    minHeight: 52,
    justifyContent: 'center',
    borderRadius: 26,
    borderWidth: 2,
    borderColor: palette.white,
  },
  skipText: { fontFamily: fonts.bold, fontSize: 18, color: palette.white },
  sound: {
    position: 'absolute',
    top: 48,
    right: 20,
    paddingHorizontal: 16,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  soundText: { fontFamily: fonts.bold, fontSize: 16, color: palette.white },
});
