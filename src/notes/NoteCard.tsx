import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { pairedElderId } from '@/backend/pairing';
import { Card } from '@/ui/components';
import { density, fonts, palette, space } from '@/ui/tokens';
import { speakHindi } from '@/voice/hindi';
import { playNote, stopNote } from './audio';
import type { NoteRow } from './check';
import { latestPlayedNote } from './notes';

// The parent's home: the family's latest note, already heard in a call, to hear again.

const P = density.parent;
const SIZE = 68;
const PLAY = 'M8 5v14l11-7z';
const PAUSE = 'M6 5h4v14H6zM14 5h4v14h-4z';

/** Shown only once a note has been played in a call; `onPlay` lets the home stop other speech. */
export function NoteCard({ onPlay }: { onPlay?: () => void }) {
  const [note, setNote] = useState<NoteRow | null>(null);
  const [playing, setPlaying] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      void pairedElderId()
        .then((id) => (id ? latestPlayedNote(id) : null))
        .catch(() => null)
        .then((n) => live && setNote(n));
      return () => {
        live = false;
      };
    }, []),
  );

  useEffect(
    () => () => {
      stopNote();
      Speech.stop();
    },
    [],
  );

  if (!note) return null;
  const from = note.from_name?.trim() || 'परिवार';

  const stop = () => {
    setPlaying(false);
    stopNote();
    Speech.stop();
  };
  const toggle = () => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
    if (playing) return stop();
    onPlay?.();
    setPlaying(true);
    const done = () => setPlaying(false);
    if (note.audio_path) void playNote(note.audio_path).then(done);
    else if (note.text) speakHindi(`${from} ने लिखा है: ${note.text}`, { onDone: done, onError: done });
  };

  return (
    <Card style={styles.card}>
      <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no">
        <Text style={styles.avatarText}>{from.slice(0, 1)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{`${from} का संदेश`}</Text>
        <Text style={styles.status}>{playing ? 'चल रहा है…' : 'फिर से सुनने के लिए दबाएँ'}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? `${from} का संदेश रोकें` : `${from} का संदेश सुनें`} onPress={toggle} style={styles.hit}>
        {({ pressed }) => (
          <View style={[styles.play, pressed && { backgroundColor: palette.peacockDeep }]}>
            <Svg width={30} height={30} viewBox="0 0 24 24" fill={palette.white}>
              <Path d={playing ? PAUSE : PLAY} />
            </Svg>
          </View>
        )}
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: palette.terracottaSoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 40, color: palette.ink },
  title: { fontFamily: fonts.bold, fontSize: P.body, lineHeight: P.body * 1.3, color: palette.ink },
  status: { fontFamily: fonts.regular, fontSize: P.caption, lineHeight: P.caption * P.lineHeight, color: palette.inkSoft },
  hit: { width: P.touch, height: P.touch, alignItems: 'center', justifyContent: 'center' },
  play: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: palette.peacock, alignItems: 'center', justifyContent: 'center' },
});
