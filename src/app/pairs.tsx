import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { closeOpen, deal, FIRST_PAIRS, flip, nextPairs, type PairCard } from '@/games/pairs';
import { Body, Button, Screen, Title } from '@/ui/components';
import { playSound } from '@/ui/sounds';
import { density, fonts, palette, radius, space } from '@/ui/tokens';
import { speakHindi } from '@/voice/hindi';

const P = density.parent;
const TURN_MS = 380;
const MISS_MS = 1100; // long enough to see both pictures

const leave = () => {
  Speech.stop();
  if (router.canGoBack()) router.back();
  else router.replace('/play');
};

/** One card: a marigold back, a picture face; it turns over in 3D, and a found pair pops gently. */
function Card({ card, size, onPress }: { card: PairCard; size: number; onPress: () => void }) {
  const shown = card.open || card.matched;
  const turn = useSharedValue(shown ? 180 : 0);
  const pop = useSharedValue(1);
  useEffect(() => {
    turn.set(withTiming(shown ? 180 : 0, { duration: TURN_MS, easing: Easing.out(Easing.cubic) }));
  }, [shown, turn]);
  useEffect(() => {
    if (card.matched) pop.set(withSequence(withTiming(1.08, { duration: 160 }), withTiming(1, { duration: 220 })));
  }, [card.matched, pop]);
  const back = useAnimatedStyle(() => ({ transform: [{ perspective: 900 }, { rotateY: `${turn.get()}deg` }, { scale: pop.get() }] }));
  const face = useAnimatedStyle(() => ({ transform: [{ perspective: 900 }, { rotateY: `${turn.get() - 180}deg` }, { scale: pop.get() }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shown ? card.face.hi : 'बंद पत्ता'}
      accessibilityState={{ disabled: card.matched }}
      accessibilityHint={shown ? undefined : 'Turns the card over'}
      onPress={onPress}
      style={{ width: size, height: size * 1.15 }}
    >
      <Animated.View style={[styles.side, styles.back, back]}>
        <Text style={styles.backMark}>✿</Text>
      </Animated.View>
      <Animated.View style={[styles.side, styles.face, card.matched && styles.found, face]}>
        <Text style={[styles.emoji, { fontSize: size * 0.42, lineHeight: size * 0.56 }]}>{card.face.emoji}</Text>
        <Text style={styles.word}>{card.face.hi}</Text>
      </Animated.View>
    </Pressable>
  );
}

/** Marigold petals that float out from the middle once every pair is found. */
function Petal({ angle, delay }: { angle: number; delay: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withTiming(1, { duration: 1400 + delay, easing: Easing.out(Easing.quad) }));
  }, [t, delay]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - t.get(),
    transform: [{ translateX: Math.cos(angle) * 150 * t.get() }, { translateY: Math.sin(angle) * 150 * t.get() - 60 * t.get() }, { rotate: `${t.get() * 220}deg` }],
  }));
  return <Animated.View style={[styles.petal, style]} />;
}

const PETALS = Array.from({ length: 16 }, (_, i) => ({ angle: (i / 16) * Math.PI * 2, delay: (i % 4) * 90 }));

export default function Pairs() {
  const { width } = useWindowDimensions();
  const [pairs, setPairs] = useState(FIRST_PAIRS);
  const [cards, setCards] = useState(() => deal(FIRST_PAIRS));
  const [won, setWon] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    speakHindi('दो एक जैसे चित्र ढूँढिए। किसी भी पत्ते को छूकर पलटिए।');
    return () => {
      clearTimeout(timer.current);
      Speech.stop();
    };
  }, []);

  const columns = cards.length <= 6 ? 2 : 3;
  const inner = Math.min(width, 640) - space.lg * 2;
  const size = Math.floor((inner - space.md * (columns - 1)) / columns);

  const press = (i: number) => {
    const r = flip(cards, i);
    if (r.event === 'ignored') return;
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
    setCards(r.cards);
    const face = r.cards[i].face.hi;
    if (r.event === 'match') {
      playSound('chime', 0.4);
      speakHindi(`${face}! बहुत बढ़िया।`);
    } else if (r.event === 'miss') {
      timer.current = setTimeout(() => setCards((c) => closeOpen(c)), MISS_MS);
    } else if (r.event === 'won') {
      setWon(true);
      playSound('success', 0.7);
      speakHindi('शाबाश! आपने सारी जोड़ियाँ ढूँढ लीं।');
    }
  };

  const again = () => {
    const next = nextPairs(pairs);
    setPairs(next);
    setCards(deal(next));
    setWon(false);
  };

  return (
    <Screen style={{ gap: P.gap }}>
      <Title mode="parent">जोड़ी मिलाओ</Title>
      <Body mode="parent" soft>
        दो एक जैसे चित्र ढूँढिए
      </Body>
      <View style={[styles.grid, { gap: space.md }]}>
        {cards.map((c, i) => (
          <Card key={`${pairs}-${c.id}`} card={c} size={size} onPress={() => press(i)} />
        ))}
        {won ? (
          <View pointerEvents="none" style={styles.burst}>
            {PETALS.map((p) => (
              <Petal key={p.angle} {...p} />
            ))}
          </View>
        ) : null}
      </View>
      {won ? (
        <View style={{ gap: space.md }}>
          <Text style={styles.cheer}>शाबाश! 🌼</Text>
          <Button mode="parent" variant="answer" label="फिर से खेलें" hint="A new round with one more pair" onPress={again} />
        </View>
      ) : null}
      <View style={{ flex: 1 }} />
      <Button mode="parent" variant="quiet" label="वापस · Back" onPress={leave} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  side: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backfaceVisibility: 'hidden' },
  back: { backgroundColor: palette.terracotta, borderWidth: 3, borderColor: palette.surface },
  backMark: { fontSize: 44, color: palette.surface, opacity: 0.85 },
  face: { backgroundColor: palette.surface, borderWidth: 2, borderColor: palette.sandDeep, gap: 2 },
  found: { borderColor: palette.leaf, backgroundColor: palette.leafSoft },
  emoji: { textAlign: 'center' },
  word: { fontFamily: fonts.bold, fontSize: P.caption + 2, lineHeight: (P.caption + 2) * 1.3, color: palette.ink },
  burst: { position: 'absolute', left: '50%', top: '45%', width: 0, height: 0 },
  petal: { position: 'absolute', width: 16, height: 10, borderRadius: 8, backgroundColor: palette.terracotta },
  cheer: { fontFamily: fonts.extrabold, fontSize: P.title, lineHeight: P.title * 1.3, color: palette.ink, textAlign: 'center' },
});
