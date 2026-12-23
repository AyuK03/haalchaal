import AsyncStorage from '@react-native-async-storage/async-storage';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { useFocusEffect } from 'expo-router';
import { Mic, Send, Square } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { myElder } from '@/backend/pairing';
import { noteStatus, type NoteRow } from '@/notes/check';
import { listNotes, MAX_SECONDS, MAX_TEXT, sendTextNote, sendVoiceNote } from '@/notes/notes';
import { BackLink, Body, Button, Card, Field, Label, Screen, Title } from '@/ui/components';
import { useHush } from '@/ui/music';
import { density, fonts, palette, space } from '@/ui/tokens';

// "Beta ka sandesh": a short voice or written note from the family, played by Saathi
// at the start of the parent's next call.

const F = density.family;
const FROM_KEY = 'haalchaal.noteFrom';

type Elder = { id: string; addressAs: string };
type Busy = 'idle' | 'recording' | 'sending';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function Notes() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [elder, setElder] = useState<Elder | null | undefined>(undefined);
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [from, setFrom] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<Busy>('idle');
  const [seconds, setSeconds] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const tick = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  useHush(busy === 'recording'); // the music must not end up in the voice note

  const refresh = useCallback(async (id: string) => setNotes(await listNotes(id).catch(() => [])), []);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      void (async () => {
        const e = await myElder().catch(() => null);
        const saved = await AsyncStorage.getItem(FROM_KEY).catch(() => null);
        if (!live) return;
        setElder(e ? { id: e.id, addressAs: e.addressAs || 'your parent' } : null);
        if (saved) setFrom(saved);
        if (e) void refresh(e.id);
      })();
      return () => {
        live = false;
      };
    }, [refresh]),
  );

  // Leaving the screen mid-recording throws the recording away.
  useEffect(
    () => () => {
      clearInterval(tick.current);
      if (recorder.isRecording) recorder.stop().catch(() => {});
    },
    [recorder],
  );

  const done = async (sent: string) => {
    setBusy('idle');
    setMessage(sent);
    await AsyncStorage.setItem(FROM_KEY, from.trim()).catch(() => {});
    if (elder) void refresh(elder.id);
  };

  const failed = (e: unknown) => {
    setBusy('idle');
    setMessage(e instanceof Error && e.message ? `Could not send: ${e.message}` : 'Could not send. Check the connection and try again.');
  };

  const stopAndSend = async () => {
    clearInterval(tick.current);
    if (!elder || !recorder.isRecording) return;
    setBusy('sending');
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      if (!recorder.uri) throw new Error('the recording was empty');
      await sendVoiceNote(elder.id, from, recorder.uri, Platform.OS === 'web');
      await done(`Sent. Saathi plays it at the start of ${elder.addressAs}'s next call.`);
    } catch (e) {
      failed(e);
    }
  };

  const record = async () => {
    setMessage(null);
    const perm = await requestRecordingPermissionsAsync().catch(() => null);
    if (!perm?.granted) {
      setMessage('Allow the microphone to record a voice note, or write one below.');
      return;
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      setMessage('Could not start recording. Write a note below instead.');
      return;
    }
    setSeconds(0);
    setBusy('recording');
    const started = Date.now();
    tick.current = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS) void stopAndSend();
    }, 250);
  };

  const cancel = async () => {
    clearInterval(tick.current);
    await recorder.stop().catch(() => {});
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    setBusy('idle');
  };

  const sendText = async () => {
    if (!elder) return;
    setMessage(null);
    setBusy('sending');
    try {
      await sendTextNote(elder.id, from, text);
      setText('');
      await done(`Sent. Saathi reads it out at the start of ${elder.addressAs}'s next call.`);
    } catch (e) {
      failed(e);
    }
  };

  const back = <BackLink label="Today" fallback="/family" />;
  if (elder === undefined) return <Screen>{back}</Screen>;
  if (elder === null) {
    return (
      <Screen>
        {back}
        <Title>Notes</Title>
        <Card>
          <Body>Add your parent and link their phone first; then you can send them notes.</Body>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      {back}
      <Title>{`A note for ${elder.addressAs}`}</Title>
      <Body soft>{`Saathi plays it at the start of ${elder.addressAs}'s next call, after saying who it is from. Up to ${MAX_SECONDS} seconds of voice, or a few lines of text.`}</Body>

      <Field label={`Your name, as ${elder.addressAs} says it`} placeholder="Rohit, Beta, Chhoti" value={from} onChangeText={setFrom} maxLength={40} />

      <Card style={{ gap: space.sm }}>
        <Label style={{ color: palette.terracotta }}>Voice note</Label>
        {busy === 'recording' ? (
          <>
            <Text style={styles.timer} accessibilityLiveRegion="polite">{`Recording · ${mmss(seconds)} of ${mmss(MAX_SECONDS)}`}</Text>
            <Button label="Stop and send" icon={<Square color={palette.white} size={18} />} onPress={() => void stopAndSend()} />
            <Button label="Cancel" variant="quiet" onPress={() => void cancel()} />
          </>
        ) : (
          <Button
            label={busy === 'sending' ? 'Sending…' : 'Record a voice note'}
            icon={<Mic color={palette.white} size={20} />}
            hint="Records up to one minute"
            onPress={() => void record()}
            disabled={busy !== 'idle'}
          />
        )}
      </Card>

      <Card style={{ gap: space.sm }}>
        <Label style={{ color: palette.terracotta }}>Or write it</Label>
        <Field label="Your note" placeholder="Maa, shaam ko phone karunga. Khana time pe kha lena." value={text} onChangeText={setText} maxLength={MAX_TEXT} multiline />
        <Button
          label="Send written note"
          variant="secondary"
          icon={<Send color={palette.white} size={18} />}
          onPress={() => void sendText()}
          disabled={busy !== 'idle' || !text.trim()}
        />
      </Card>

      {message ? <Body>{message}</Body> : null}
      <Body soft>Saathi never acts on what a note asks. A note about money, bank details or changing medicines is followed by a reminder to check with the family or the doctor.</Body>

      {notes.length ? (
        <Card style={{ gap: space.sm }}>
          <Label>Sent notes</Label>
          {notes.map((n) => (
            <View key={n.id} style={styles.note}>
              <Text style={styles.noteText} numberOfLines={3}>
                {n.audio_path ? `Voice note${n.text ? `: “${n.text}”` : ''}` : n.text}
              </Text>
              <Text style={styles.noteStatus}>{noteStatus(n)}</Text>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  timer: { fontFamily: fonts.bold, fontSize: F.title, color: palette.ink },
  note: { gap: 2, paddingTop: space.xs, borderTopWidth: 1, borderTopColor: palette.sandDeep },
  noteText: { fontFamily: fonts.medium, fontSize: F.body, color: palette.ink },
  noteStatus: { fontFamily: fonts.medium, fontSize: F.caption, color: palette.inkSoft },
});
