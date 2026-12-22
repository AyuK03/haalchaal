import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Check, ChevronLeft, Mic } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { CoachHook } from '@/family/demo';
import { loadHooks } from '@/family/load';
import { useFamily } from '@/family/useFamily';
import { Appear, Body, Button, Card, Screen, Title } from '@/ui/components';
import { density, fonts, palette, radius, space } from '@/ui/tokens';

const F = density.family;
const TOGGLE = 44;

const tap = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

export default function Coach() {
  const state = useFamily();
  const [hooks, setHooks] = useState<CoachHook[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [talked, setTalked] = useState<string[]>([]);
  const addressAs = state.kind === 'sample' || state.kind === 'real' ? state.day.addressAs : state.kind === 'empty' ? state.addressAs : 'your parent';

  // Real talking points come from the call-coach function; the sample day has its own.
  useEffect(() => {
    if (state.kind === 'real')
      loadHooks(state)
        .then(setHooks)
        .catch(() => setFailed(true));
  }, [state]);
  const shown = state.kind === 'sample' ? state.day.hooks : hooks;
  const [noteInfo, setNoteInfo] = useState<string | null>(null);

  const toggle = (id: string) => {
    tap();
    setTalked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  };

  const goBack = () => {
    tap();
    if (router.canGoBack()) router.back();
    else router.replace('/family');
  };

  const recordNote = () => {
    const info = `Recording arrives with the voice build. Until then, tell ${addressAs} on your call tonight.`;
    setNoteInfo(info);
    AccessibilityInfo.announceForAccessibility(info);
  };

  return (
    <Screen>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to Today"
        onPress={goBack}
        hitSlop={space.sm}
        style={({ pressed }) => [styles.back, { opacity: pressed ? 0.7 : 1 }]}
      >
        <ChevronLeft color={palette.peacock} size={22} strokeWidth={2.5} />
        <Text style={styles.backText}>Today</Text>
      </Pressable>

      <Title>For your call tonight</Title>
      <Body soft>
        {state.kind === 'real' || state.kind === 'sample'
          ? `From ${addressAs}'s latest call with Saathi. Tick what you talked about.`
          : `Once ${addressAs} talks with Saathi, two or three things to bring up on your call appear here.`}
      </Body>
      {state.kind === 'real' && !shown && !failed ? <Body soft>Reading the latest call…</Body> : null}
      {failed ? (
        <Card tone="sand">
          <Body>{`Couldn't get today's talking points just now. Open Today to read ${addressAs}'s call.`}</Body>
        </Card>
      ) : null}

      {(shown ?? []).map((hook, i) => {
        const done = talked.includes(hook.id);
        return (
          <Appear key={hook.id} i={i}>
            <Card style={done ? { ...styles.hook, ...styles.hookDone } : styles.hook}>
              <View style={styles.hookText}>
                <Text style={styles.hookTitle}>{hook.title}</Text>
                <Body soft>{hook.detail}</Body>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Talked about: ${hook.title}`}
                accessibilityState={{ checked: done }}
                onPress={() => toggle(hook.id)}
                style={({ pressed }) => [styles.toggleHit, { opacity: pressed ? 0.8 : 1 }]}
              >
                <View style={[styles.toggle, done && styles.toggleOn]}>
                  {done ? <Check color={palette.white} size={24} strokeWidth={3} /> : null}
                </View>
              </Pressable>
            </Card>
          </Appear>
        );
      })}

      <Text style={styles.count} accessibilityLiveRegion="polite">
        {shown?.length ? `${talked.length} of ${shown.length} talked about` : ''}
      </Text>

      <Button label="Record a voice note for tomorrow" icon={<Mic color={palette.white} size={22} />} onPress={recordNote} />
      {noteInfo ? <Body soft>{noteInfo}</Body> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 48, paddingRight: space.sm, marginLeft: -space.xs },
  backText: { fontFamily: fonts.semibold, fontSize: F.body, color: palette.peacock },
  hook: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  hookDone: { borderColor: palette.leafLine },
  hookText: { flex: 1, gap: space.xs },
  hookTitle: { fontFamily: fonts.bold, fontSize: F.lead, lineHeight: F.lead * 1.3, color: palette.ink },
  // The circle is 44 to match the design; the pressable around it keeps the touch target at 52.
  toggleHit: { width: F.touch, height: F.touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  toggle: {
    width: TOGGLE,
    height: TOGGLE,
    borderRadius: TOGGLE / 2,
    borderWidth: 2,
    borderColor: palette.control,
    backgroundColor: palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleOn: { backgroundColor: palette.leaf, borderColor: palette.leaf },
  count: { fontFamily: fonts.semibold, fontSize: F.body, color: palette.inkSoft, textAlign: 'center' },
});
