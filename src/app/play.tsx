import { router } from 'expo-router';
import { LayoutGrid, Wind } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HelpButton } from '@/help/HelpButton';
import { Button, Screen, Title } from '@/ui/components';
import { density, fonts, palette, radius, space } from '@/ui/tokens';

const P = density.parent;

const TILES = [
  { href: '/pairs', Icon: LayoutGrid, title: 'जोड़ी मिलाओ', hint: 'A gentle picture-matching game' },
  { href: '/calm', Icon: Wind, title: 'एक मिनट आराम', hint: 'One minute of slow breathing with music' },
] as const;

/** "खेल और आराम": two big tiles, a game and a breathing minute. Saathi's word games happen in the call. */
export default function Play() {
  return (
    <Screen style={{ gap: P.gap }} footer={<HelpButton />}>
      <Title mode="parent">खेल और आराम</Title>
      {TILES.map((t) => (
        <View key={t.href}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.title}
            accessibilityHint={t.hint}
            onPress={() => router.push(t.href)}
            style={({ pressed }) => [styles.tile, pressed && { transform: [{ scale: 0.98 }], backgroundColor: palette.sand }]}
          >
            <View style={styles.icon}>
              <t.Icon color={palette.peacock} size={40} strokeWidth={1.8} />
            </View>
            <Text style={[styles.title, { flex: 1 }]}>{t.title}</Text>
          </Pressable>
        </View>
      ))}
      <View style={{ flex: 1 }} />
      <Button mode="parent" variant="quiet" label="वापस" hint="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/parent'))} />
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
  icon: { width: 76, height: 76, borderRadius: 38, backgroundColor: palette.peacockSoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: P.body + 4, lineHeight: (P.body + 4) * 1.3, color: palette.ink },
});
