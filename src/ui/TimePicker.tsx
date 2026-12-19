import * as Haptics from 'expo-haptics';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { addMinutes, display, label } from './time';
import { fonts, palette, radius, space } from './tokens';

// No typing, no 24-hour clock: a large time with the part of the day in words,
// big − / + buttons in 15-minute steps, and one-tap presets.

const DEFAULT_PRESETS = ['08:00', '09:00', '10:30', '16:00', '18:00', '19:00'];

const tap = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

function Step({ sign, hint, onPress }: { sign: '−' | '+'; hint: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.step, pressed && { backgroundColor: palette.sand }]}
    >
      <Text style={styles.stepText}>{sign}</Text>
    </Pressable>
  );
}

export function TimePicker({
  value,
  onChange,
  title,
  presets = DEFAULT_PRESETS,
}: {
  value: string; // "HH:mm"
  onChange: (next: string) => void;
  title: string;
  presets?: string[];
}) {
  const d = display(value);
  const later = () => onChange(addMinutes(value, 15));
  const earlier = () => onChange(addMinutes(value, -15));

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      <View
        style={styles.row}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={title}
        accessibilityValue={{ text: label(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'increment' ? later() : earlier())}
      >
        <Step sign="−" hint="15 minutes earlier" onPress={earlier} />
        <View style={styles.readout}>
          <Text style={styles.clock}>{d.clock}</Text>
          <Text style={styles.part}>
            {d.hi} · {d.en}
          </Text>
        </View>
        <Step sign="+" hint="15 minutes later" onPress={later} />
      </View>
      <View style={styles.presets}>
        {presets.map((p) => {
          const pd = display(p);
          const on = p === value;
          return (
            <Pressable
              key={p}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`Set to ${label(p)}`}
              onPress={() => {
                tap();
                onChange(p);
              }}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={styles.chipText}>
                {pd.clock} {pd.hi}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.sandDeep,
    padding: space.md,
    gap: space.md,
  },
  title: { fontFamily: fonts.bold, fontSize: 16, color: palette.inkSoft, letterSpacing: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: palette.control,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surface,
  },
  stepText: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 34, color: palette.ink },
  readout: { alignItems: 'center' },
  clock: { fontFamily: fonts.extrabold, fontSize: 44, lineHeight: 52, color: palette.ink },
  part: { fontFamily: fonts.semibold, fontSize: 18, color: palette.terracotta },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: palette.sandDeep,
    backgroundColor: palette.paper,
    justifyContent: 'center',
  },
  chipOn: { borderColor: palette.terracotta, backgroundColor: palette.terracottaSoft },
  chipText: { fontFamily: fonts.semibold, fontSize: 16, color: palette.ink },
});
