import * as Haptics from 'expo-haptics';
import { Redirect, router, useFocusEffect } from 'expo-router';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { MapPin, MessageCircle } from 'lucide-react-native';

import { Ring } from '../../modules/haalchaal-ring';
import { HelpButton } from '@/help/HelpButton';
import { NoteCard } from '@/notes/NoteCard';
import { useConsentGate } from '@/trust/ConsentGate';
import { UpdateBanner } from '@/update/UpdateBanner';
import { Body, Button, Card, Screen, Title } from '@/ui/components';
import { display } from '@/ui/time';
import { speakHindi } from '@/voice/hindi';
import { pairedElderId, pairedName } from '@/backend/pairing';
import { density, fonts, palette, space } from '@/ui/tokens';

const P = density.parent;
const DEFAULT_TIMES = ['10:30', '19:00'];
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

  useEffect(() => () => void Speech.stop(), []);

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
    router.push('/talk');
  };

  const consent = useConsentGate();
  const next = display(today.next);
  const nextText = `${today.tomorrow ? 'कल ' : ''}${next.hi} ${next.clock} बजे`;

  // A linked phone needs the parent's own yes before Saathi calls (src/app/consent.tsx).
  if (consent === 'needed') return <Redirect href="/consent" />;
  if (consent === 'loading') return <Screen>{null}</Screen>;

  return (
    <>
      <Screen style={{ gap: P.gap }}>
        <View style={{ marginTop: space.md }}>
          <Title mode="parent">नमस्ते, {name}</Title>
          <Body mode="parent" soft>
            {today.date}
          </Body>
        </View>

        <Button
          mode="parent"
          variant="primary"
          label="साथी से बात करें"
          hint="Talk to Saathi now"
          icon={<MessageCircle color={palette.white} size={30} />}
          onPress={talk}
          style={{ minHeight: 96 }}
        />
        <Button
          mode="parent"
          variant="secondary"
          label="मैं कहाँ हूँ?"
          hint="Where am I? Says where you are and the way home"
          icon={<MapPin color={palette.white} size={30} />}
          onPress={() => {
            if (playing) stopNote();
            router.push('/where');
          }}
          style={{ minHeight: 96 }}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`अगला कॉल ${nextText}`}
          accessibilityHint="Opens the daily call times"
          onPress={() => router.push('/daily-call')}
          style={styles.nextRow}
        >
          <Text style={styles.nextLine}>{`अगला कॉल: ${nextText} ›`}</Text>
        </Pressable>

        {/* A paired phone shows the family's latest note; an unpaired one, a sample */}
        {paired ? <NoteCard onPlay={stopNote} /> : (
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

        <UpdateBanner mode="parent" />
        <View style={{ flex: 1 }} />
        <HelpButton onStart={stopNote} />
        {paired ? (
          <Button mode="parent" variant="quiet" label="साथी की सेटिंग" hint="Saathi settings: privacy, turn Saathi off" onPress={() => router.push('/consent')} />
        ) : null}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  nextRow: { minHeight: P.touch, justifyContent: 'center' },
  nextLine: { fontFamily: fonts.semibold, fontSize: P.body, lineHeight: P.body * 1.3, color: palette.inkSoft },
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
});
