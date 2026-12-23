import { Music, VolumeX } from 'lucide-react-native';
import { usePathname } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { setMusicOn, useMusic } from './music';
import { palette, shadow } from './tokens';

const SIZE = 52;

/** A small round button, top right on every screen, to turn the background music off or on. Hidden where it is quiet anyway. */
export function MusicToggle() {
  const { on, quietScreens } = useMusic();
  const insets = useSafeAreaInsets();
  // The family app keeps its header for its own controls; its music switch is in Family settings.
  const family = usePathname().startsWith('/family');
  if (quietScreens || family) return null;
  const Icon = on ? Music : VolumeX;
  return (
    <Animated.View entering={FadeIn.duration(400)} exiting={FadeOut.duration(200)} style={[styles.wrap, { top: insets.top + 8, right: insets.right + 8 }]}>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: on }}
        accessibilityLabel={on ? 'संगीत बंद करें · Turn music off' : 'संगीत चालू करें · Turn music on'}
        hitSlop={8}
        onPress={() => setMusicOn(!on)}
        style={({ pressed }) => [styles.button, pressed && { transform: [{ scale: 0.94 }] }]}
      >
        <Icon color={on ? palette.peacock : palette.inkSoft} size={24} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute' },
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.sandDeep,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
});
