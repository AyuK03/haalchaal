import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { density, fonts, palette, radius, shadow, space, type Mode } from './tokens';

// Aangan building blocks. Every control is a real button with an accessible
// label, at least the mode's touch height, and a soft haptic tap on phones.

export function Screen({ children, scroll = true, style }: { children: ReactNode; scroll?: boolean; style?: ViewStyle }) {
  const body = <View style={[styles.page, style]}>{children}</View>;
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
      </KeyboardAvoidingView>
    </SafeAreaView>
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

type ButtonVariant = 'primary' | 'secondary' | 'answer' | 'quiet' | 'dark' | 'help';

const variantStyle: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
  primary: { bg: palette.terracotta, fg: palette.white },
  secondary: { bg: palette.peacock, fg: palette.white },
  answer: { bg: palette.leaf, fg: palette.white },
  dark: { bg: palette.ink, fg: palette.white },
  quiet: { bg: palette.surface, fg: palette.ink, border: palette.control },
  help: { bg: palette.dangerSoft, fg: palette.danger, border: palette.danger },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  mode = 'family',
  icon,
  hint,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  mode?: Mode;
  icon?: ReactNode;
  hint?: string;
  style?: ViewStyle;
}) {
  const d = density[mode];
  const v = variantStyle[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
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

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.paper },
  scroll: { flexGrow: 1 },
  page: { flexGrow: 1, padding: space.lg, gap: space.md, width: '100%', maxWidth: 640, alignSelf: 'center' },
  label: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 0.6, color: palette.inkSoft, textTransform: 'uppercase' },
  card: { borderRadius: radius.lg, padding: space.md + 2, ...shadow.card },
  cardBorder: { borderWidth: 1, borderColor: palette.sandDeep },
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
