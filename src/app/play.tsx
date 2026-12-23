import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Appear, Body, Button, Screen, Title } from '@/ui/components';
import { density, fonts, palette, radius, space } from '@/ui/tokens';

const P = density.parent;

const TILES = [
  { href: '/pairs', emoji: '🌸', title: 'जोड़ी मिलाओ', line: 'एक जैसे चित्र ढूँढिए', hint: 'A gentle picture-matching game' },
  { href: '/calm', emoji: '🌬️', title: 'एक मिनट आराम', line: 'गोले के साथ धीरे-धीरे साँस', hint: 'One minute of slow breathing with music' },
] as const;

/** "खेल और आराम": two big tiles, a game and a breathing minute. Saathi's word games happen in the call. */
export default function Play() {
  return (
    <Screen style={{ gap: P.gap }}>
      <Title mode="parent">खेल और आराम</Title>
      <Body mode="parent" soft>
        जो मन करे, चुनिए
      </Body>
      {TILES.map((t, i) => (
        <Appear key={t.href} i={i}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.title}
            accessibilityHint={t.hint}
            onPress={() => router.push(t.href)}
            style={({ pressed }) => [styles.tile, pressed && { transform: [{ scale: 0.98 }], backgroundColor: palette.sand }]}
          >
            <Text style={styles.emoji}>{t.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t.title}</Text>
              <Text style={styles.line}>{t.line}</Text>
            </View>
          </Pressable>
        </Appear>
      ))}
      <View style={{ flex: 1 }} />
      <Button mode="parent" variant="quiet" label="वापस · Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/parent'))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    minHeight: 120,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.sandDeep,
  },
  emoji: { fontSize: 52, lineHeight: 64 },
  title: { fontFamily: fonts.bold, fontSize: P.body + 4, lineHeight: (P.body + 4) * 1.3, color: palette.ink },
  line: { fontFamily: fonts.regular, fontSize: P.caption + 1, lineHeight: (P.caption + 1) * 1.4, color: palette.inkSoft },
});
