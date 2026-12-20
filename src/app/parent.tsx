import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Ring } from '../../modules/haalchaal-ring';
import { Body, Button, Card, Screen, Title } from '@/ui/components';
import { display } from '@/ui/time';
import { speakHindi } from '@/voice/hindi';
import { pairedElderId, pairedName } from '@/backend/pairing';
import { density, fonts, palette, space } from '@/ui/tokens';

const P = density.parent;
const DEFAULT_TIMES = ['10:30', '19:00'];
const HELP_SECONDS = 5;
const NOTE = 'अम्मा, मैं रोहित। आज शाम को फ़ोन करूँगा। अपना ध्यान रखना।';
const PLAY_SIZE = 68;
const PLAY_ICON = 'M8 5v14l11-7z';
const PAUSE_ICON = 'M6 5h4v14H6zM14 5h4v14h-4z';

const pad = (n: number) => String(n).padStart(2, '0');

/** Today's date in Hindi and the next daily call after now. */
function readToday() {
  const now = new Date();
  const saved = Ring?.getDailyTimes();
  const times = [...(saved?.length ? saved : DEFAULT_TIMES)].sort();
  const later = times.find((t) => t > `${pad(now.getHours())}:${pad(now.getMinutes())}`);
  return {
    date: now.toLocaleDateString('hi-IN', { weekday: 'long', day: 'numeric', month: 'long' }),
    next: later ?? times[0],
    tomorrow: !later,
  };
}

export default function ParentHome() {
  const [today, setToday] = useState(readToday);
  const [playing, setPlaying] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpLeft, setHelpLeft] = useState(HELP_SECONDS);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [name, setName] = useState('अम्मा');
  const [paired, setPaired] = useState(false);

  useEffect(() => {
    pairedName().then((n) => n && setName(n));
    pairedElderId().then((id) => setPaired(!!id));
  }, []);

  // Back from the call-time setup: show the new next call.
  useFocusEffect(useCallback(() => setToday(readToday()), []));

  // Android keeps the app alive for days, so a date read once at launch goes stale.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(readToday());
    });
    return () => sub.remove();
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      Speech.stop();
    },
    [],
  );

  const stopNote = () => {
    setPlaying(false);
    Speech.stop();
  };

  const toggleNote = () => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
    if (playing) {
      stopNote();
      return;
    }
    setPlaying(true);
    const done = () => setPlaying(false);
    // No onStopped: a late stop event from a paused note would mark the replay as finished.
    speakHindi(NOTE, { onDone: done, onError: done });
  };

  const talk = () => {
    if (playing) stopNote();
    router.push('/call?source=answer');
  };

  const closeHelp = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setHelpOpen(false);
  };

  const startHelp = () => {
    if (timer.current) return;
    stopNote();
    speakHindi(`${HELP_SECONDS} सेकंड में 112 पर फ़ोन लगेगा`);
    // Counted from the clock, not by ticks: timers run late when the phone is busy.
    const end = Date.now() + HELP_SECONDS * 1000;
    setHelpLeft(HELP_SECONDS);
    setHelpOpen(true);
    timer.current = setInterval(() => {
      const left = Math.ceil((end - Date.now()) / 1000);
      if (left > 0) {
        setHelpLeft(left);
        return;
      }
      closeHelp();
      // tel: only opens the dialer with 112 filled in; the parent still presses call.
      Linking.openURL('tel:112').catch(() => speakHindi('फ़ोन नहीं खुल सका। 112 पर ख़ुद फ़ोन लगाएँ।'));
    }, 200);
  };

  const cancelHelp = () => {
    closeHelp();
    Speech.stop();
  };

  const next = display(today.next);
  const nextText = `${today.tomorrow ? 'कल ' : ''}${next.hi} ${next.clock} बजे`;

  return (
    <>
      <Screen style={{ gap: P.gap }}>
        <View style={{ marginTop: space.md }}>
          <Title mode="parent">नमस्ते, {name}</Title>
          <Body mode="parent" soft>
            {today.date}
          </Body>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`अगला कॉल ${nextText}`}
          accessibilityHint="Opens the daily call times"
          onPress={() => router.push('/daily-call')}
        >
          <Card tone="sand" style={{ gap: space.xs }}>
            <Text style={styles.nextLabel}>अगला कॉल · समय बदलें ›</Text>
            <Text style={styles.nextTime}>{nextText}</Text>
          </Card>
        </Pressable>

        <Button mode="parent" variant="primary" label="अभी बात करें" hint="Talk to Saathi now" onPress={talk} style={{ minHeight: 88 }} />

        {/* shortcut: a sample message until family notes sync; hidden on a real, paired phone */}
        {paired ? null : (
          <Card style={styles.note}>
          <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no">
            <Text style={styles.avatarText}>र</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.noteTitle}>रोहित का संदेश</Text>
            <Text style={styles.noteStatus}>{playing ? 'चल रहा है…' : 'नया संदेश, सुनने के लिए दबाएँ'}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? 'रोहित का संदेश रोकें' : 'रोहित का संदेश सुनें'}
            onPress={toggleNote}
            style={styles.playHit}
          >
            {({ pressed }) => (
              <View style={[styles.play, pressed && { backgroundColor: palette.peacockDeep }]}>
                <Svg width={30} height={30} viewBox="0 0 24 24" fill={palette.white}>
                  <Path d={playing ? PAUSE_ICON : PLAY_ICON} />
                </Svg>
              </View>
            )}
          </Pressable>
          </Card>
        )}

        <View style={{ flex: 1 }} />
        <Button
          mode="parent"
          variant="help"
          label="मदद चाहिए"
          hint="Opens the phone dialer with 112 after a 5 second countdown you can cancel"
          onPress={startHelp}
        />
      </Screen>

      <Modal visible={helpOpen} animationType="fade" onRequestClose={cancelHelp}>
        <SafeAreaView style={styles.panel}>
          <View style={styles.panelInner}>
            <View style={styles.panelBody}>
              <Text accessibilityRole="header" style={styles.panelTitle}>
                मदद
              </Text>
              <Text style={styles.count} accessibilityElementsHidden importantForAccessibility="no">
                {helpLeft}
              </Text>
              <Text style={styles.panelText}>{helpLeft} सेकंड में 112 पर फ़ोन लगेगा</Text>
              <Text style={styles.panelNote}>फ़ोन में नंबर खुलेगा, फिर कॉल का बटन दबाएँ।</Text>
            </View>
            <Button mode="parent" variant="quiet" label="रद्द करें · Cancel" hint="Stops the call to 112" onPress={cancelHelp} style={styles.cancel} />
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  nextLabel: { fontFamily: fonts.semibold, fontSize: P.body, lineHeight: P.body * 1.3, color: palette.ink },
  nextTime: { fontFamily: fonts.extrabold, fontSize: P.display, lineHeight: P.display * 1.25, color: palette.ink },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: palette.terracottaSoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 40, color: palette.ink },
  noteTitle: { fontFamily: fonts.bold, fontSize: P.body, lineHeight: P.body * 1.3, color: palette.ink },
  noteStatus: { fontFamily: fonts.regular, fontSize: P.caption, lineHeight: P.caption * P.lineHeight, color: palette.inkSoft },
  playHit: { width: P.touch, height: P.touch, alignItems: 'center', justifyContent: 'center' },
  play: {
    width: PLAY_SIZE,
    height: PLAY_SIZE,
    borderRadius: PLAY_SIZE / 2,
    backgroundColor: palette.peacock,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: { flex: 1, backgroundColor: palette.danger },
  panelInner: { flex: 1, padding: space.lg, gap: space.lg },
  panelBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
  panelTitle: { fontFamily: fonts.extrabold, fontSize: P.title, lineHeight: P.title * 1.25, color: palette.white },
  count: { fontFamily: fonts.extrabold, fontSize: 132, lineHeight: 156, color: palette.white },
  panelText: { fontFamily: fonts.bold, fontSize: P.title, lineHeight: P.title * 1.3, color: palette.white, textAlign: 'center' },
  panelNote: { fontFamily: fonts.medium, fontSize: P.body, lineHeight: P.body * P.lineHeight, color: palette.white, textAlign: 'center' },
  cancel: { minHeight: 104, backgroundColor: palette.white, borderColor: palette.white },
});
