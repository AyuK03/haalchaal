import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { density, fonts, palette, radius, space, type Mode } from './tokens';

// Aangan building blocks. Every control is a real button with an accessible
// label, at least the mode's touch height, and a soft haptic tap on phones.

/** A page. `footer` stays pinned at the bottom outside the scroll (the parent's Help button), so it is never off screen. */
export function Screen({ children, scroll = true, style, footer }: { children: ReactNode; scroll?: boolean; style?: ViewStyle; footer?: ReactNode }) {
  // A gentle fade as each screen opens; Reanimated skips it when the phone asks for less motion.
  const body = (
    <Animated.View entering={FadeIn.duration(220)} style={[styles.page, style]}>
      {children}
    </Animated.View>
  );
  return (
    <SafeAreaView style={styles.safe}>
      {/* The keyboard pushes the page up instead of covering the field being typed in. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        {scroll ? (
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {body}
          </ScrollView>
        ) : (
          body
        )}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** A quiet fade as content arrives (only where it changes, never a staggered parade). */
export function Appear({ children, style }: { children: ReactNode; i?: number; style?: ViewStyle }) {
  return (
    <Animated.View entering={FadeIn.duration(240)} style={style}>
      {children}
    </Animated.View>
  );
}

/** Placeholder cards while a screen loads: a slow, soft pulse, still when the phone asks for less motion. */
export function Skeleton({ cards = 2 }: { cards?: number }) {
  const reduce = useReducedMotion();
  const glow = useSharedValue(0.55);
  useEffect(() => {
    if (!reduce) glow.set(withRepeat(withTiming(1, { duration: 900 }), -1, true));
  }, [reduce, glow]);
  const pulse = useAnimatedStyle(() => ({ opacity: glow.get() }));
  return (
    <View accessible accessibilityLabel="Loading" style={{ gap: space.md }}>
      {Array.from({ length: cards }, (_, i) => (
        <Animated.View key={i} style={[styles.skeleton, { height: i ? 88 : 132 }, pulse]} />
      ))}
    </View>
  );
}

type TextProps = { children: ReactNode; mode?: Mode; style?: TextStyle };

export function Title({ children, mode = 'family', style }: TextProps) {
  const d = density[mode];
  return (
    <Text accessibilityRole="header" style={[{ fontFamily: fonts.extrabold, fontSize: d.title, lineHeight: d.title * 1.25, color: palette.ink }, style]}>
      {children}
    </Text>
  );
}

export function Body({ children, mode = 'family', style, soft }: TextProps & { soft?: boolean }) {
  const d = density[mode];
  return (
    <Text style={[{ fontFamily: fonts.regular, fontSize: d.body, lineHeight: d.body * d.lineHeight, color: soft ? palette.inkSoft : palette.ink }, style]}>
      {children}
    </Text>
  );
}

export function Label({ children, style }: { children: ReactNode; style?: TextStyle }) {
  return <Text style={[styles.label, style]}>{children}</Text>;
}

export function Card({ children, style, tone = 'surface' }: { children: ReactNode; style?: ViewStyle; tone?: 'surface' | 'sand' | 'peacock' | 'leaf' | 'danger' }) {
  const bg = { surface: palette.surface, sand: palette.sand, peacock: palette.peacockSoft, leaf: palette.leafSoft, danger: palette.dangerSoft }[tone];
  return <View style={[styles.card, { backgroundColor: bg }, tone === 'surface' && styles.cardBorder, style]}>{children}</View>;
}

type ButtonVariant = 'primary' | 'secondary' | 'answer' | 'quiet' | 'dark' | 'help' | 'alarm';

const variantStyle: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
  primary: { bg: palette.terracotta, fg: palette.white },
  secondary: { bg: palette.peacock, fg: palette.white },
  answer: { bg: palette.leaf, fg: palette.white },
  dark: { bg: palette.ink, fg: palette.white },
  quiet: { bg: palette.surface, fg: palette.ink, border: palette.control },
  help: { bg: palette.dangerSoft, fg: palette.danger, border: palette.danger },
  alarm: { bg: palette.danger, fg: palette.white }, // the "red button" the emergency scripts name: 112 only
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  mode = 'family',
  icon,
  hint,
  style,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  mode?: Mode;
  icon?: ReactNode;
  hint?: string;
  style?: ViewStyle;
  disabled?: boolean;
}) {
  const d = density[mode];
  // Disabled: sand and soft ink (a pair the contrast test covers), never faded.
  const v = disabled ? { bg: palette.sand, fg: palette.inkSoft, border: palette.sandDeep } : variantStyle[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: d.touch,
          backgroundColor: v.bg,
          borderColor: v.border ?? v.bg,
          borderRadius: mode === 'parent' ? radius.pill : radius.md,
          opacity: pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      {icon}
      <Text style={{ fontFamily: fonts.bold, fontSize: d.button, color: v.fg, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

/** A labelled text box, sized for the mode. */
export function Field({ label, mode = 'family', style, ...input }: TextInputProps & { label: string; mode?: Mode }) {
  const d = density[mode];
  return (
    <View style={{ gap: space.xs }}>
      <Text style={[styles.fieldLabel, { fontSize: d.caption + 2 }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={palette.inkSoft}
        style={[styles.field, { minHeight: d.touch, fontSize: d.body }, style]}
        {...input}
      />
    </View>
  );
}

/** One line of a checklist: a state the app needs, and a way to fix it. */
export function CheckRow({ ok, title, detail, fixLabel, onFix }: { ok: boolean; title: string; detail: string; fixLabel?: string; onFix?: () => void }) {
  return (
    <Card tone={ok ? 'surface' : 'sand'} style={{ gap: space.sm }}>
      <View style={styles.checkHead}>
        <View accessibilityElementsHidden importantForAccessibility="no" style={[styles.dot, { backgroundColor: ok ? palette.leaf : palette.terracotta }]}>
          <Text style={styles.dotText}>{ok ? '✓' : '!'}</Text>
        </View>
        <Text style={styles.checkTitle} accessibilityLabel={`${title}: ${ok ? 'done' : 'needs attention'}`}>
          {title}
        </Text>
      </View>
      <Body soft>{detail}</Body>
      {!ok && fixLabel && onFix ? <Button label={fixLabel} onPress={onFix} variant="secondary" /> : null}
    </Card>
  );
}

/** "‹ Today": back, or to `fallback` when the screen was opened directly. */
export function BackLink({ label, fallback }: { label: string; fallback: Href }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Back to ${label}`}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
      hitSlop={space.sm}
      style={({ pressed }) => [styles.back, { opacity: pressed ? 0.7 : 1 }]}
    >
      <ChevronLeft color={palette.peacock} size={22} strokeWidth={2.5} />
      <Text style={styles.backText}>{label}</Text>
    </Pressable>
  );
}

/** Choice chips (family mode): the ones in `value` are on; the caller decides one or several. */
export function Chips<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T[]; onChange: (v: T) => void }) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            onPress={() => {
              if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
              onChange(o.value);
            }}
            style={[styles.chip, on && styles.chipOn]}
          >
            <Text style={styles.chipText}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 44, gap: 2 },
  backText: { fontFamily: fonts.semibold, fontSize: 17, color: palette.peacock },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: palette.sandDeep,
    backgroundColor: palette.surface,
    justifyContent: 'center',
  },
  chipOn: { borderColor: palette.terracotta, backgroundColor: palette.terracottaSoft },
  chipText: { fontFamily: fonts.semibold, fontSize: 16, color: palette.ink },
  safe: { flex: 1, backgroundColor: palette.paper },
  scroll: { flexGrow: 1 },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md, borderTopWidth: 1, borderTopColor: palette.sandDeep, backgroundColor: palette.paper, width: '100%', maxWidth: 640, alignSelf: 'center' },
  page: { flexGrow: 1, padding: space.lg, gap: space.md, width: '100%', maxWidth: 640, alignSelf: 'center' },
  label: { fontFamily: fonts.semibold, fontSize: 15, color: palette.inkSoft },
  card: { borderRadius: radius.lg, padding: space.md + 2 },
  cardBorder: { borderWidth: 1, borderColor: palette.sandDeep },
  skeleton: { borderRadius: radius.lg, backgroundColor: palette.sand },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderWidth: 2,
  },
  checkHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  dotText: { color: palette.white, fontFamily: fonts.bold, fontSize: 15, lineHeight: 18 },
  checkTitle: { flex: 1, fontFamily: fonts.bold, fontSize: 18, color: palette.ink },
  fieldLabel: { fontFamily: fonts.bold, color: palette.ink },
  field: {
    borderWidth: 2,
    borderColor: palette.control,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    backgroundColor: palette.surface,
    fontFamily: fonts.regular,
    color: palette.ink,
  },
});
