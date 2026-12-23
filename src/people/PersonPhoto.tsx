import { Image } from 'expo-image';
import { User } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { palette } from '@/ui/tokens';

/**
 * A round face: the family's photo when there is one, else a plain silhouette (as
 * WhatsApp shows). `cacheKey` is the stored path, so the photo shows offline once seen.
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
    <View style={[round, styles.initial]} accessibilityLabel={name}>
      <User color={palette.control} size={size * 0.55} strokeWidth={1.5} />
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { backgroundColor: palette.sand },
  initial: { backgroundColor: palette.sand, alignItems: 'center', justifyContent: 'center' },
});
