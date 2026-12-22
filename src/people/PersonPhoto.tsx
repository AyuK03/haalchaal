import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { fonts, palette } from '@/ui/tokens';

/**
 * A round face: the family's photo when there is one, else the first letter of the
 * name. `cacheKey` is the stored path, so the photo shows offline once seen.
 */
export function PersonPhoto({ name, path, url, size }: { name: string; path?: string; url?: string; size: number }) {
  const [failed, setFailed] = useState(false);
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (path && !failed) {
    return (
      <Image
        source={{ uri: url ?? `https://offline.invalid/${path}`, cacheKey: path }}
        cachePolicy="disk"
        contentFit="cover"
        transition={250}
        onError={() => setFailed(true)}
        style={[round, styles.photo]}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View style={[round, styles.initial]}>
      <Text style={[styles.letter, { fontSize: size * 0.42, lineHeight: size * 0.56 }]}>{[...name.trim()][0] ?? '?'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { backgroundColor: palette.sand },
  initial: { backgroundColor: palette.terracottaSoft, alignItems: 'center', justifyContent: 'center' },
  letter: { fontFamily: fonts.bold, color: palette.ink },
});
