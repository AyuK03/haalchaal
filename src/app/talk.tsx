import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import * as Speech from 'expo-speech';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { newCall, runTurn, type TurnResult } from '@/agent/turn';
import { ProxyError, proxyLlm } from '@/backend/llm';
import { Ring } from '../../modules/haalchaal-ring';
import { pairedProfile } from '@/backend/profile';
import { transcribe } from '@/backend/stt';
import { addTurn, newRecord, type CallRecord } from '@/call/record';
import { raiseAlerts, saveCall } from '@/sync/device';
import { compileProfile } from '@/profile/compile';
import { Button } from '@/ui/components';
import { density, fonts, palette, radius, space } from '@/ui/tokens';
import { speakHindi } from '@/voice/hindi';

// Talk to Saathi by typing: the real conversation engine end to end (safety
// checks, the model through the server proxy, output checks, fallback).
// Speak with tap-to-talk (Whisper through the stt function) or type; replies
// are read aloud with the phone's Hindi voice.

const DEMO_PROFILE = compileProfile({
  elder: { name: 'Kamla Devi', addressAs: 'Amma' },
  routines: [{ label: 'shaam ki walk', when: 'evening' }],
  interests: ['cricket', 'purane gaane', 'khana banana'],
  people: [{ name: 'Rohit', relation: 'beta' }, { name: 'Mrs Verma', relation: 'padosi' }],
});

type Line = { who: 'parent' | 'saathi'; text: string; tag?: string };

const greeting = (addressAs: string) => `नमस्ते ${addressAs}! आज दिन कैसा रहा?`;
const partOfDay = (h: number) => (h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening');

const friendly = (e: unknown) =>
  e instanceof ProxyError && e.code === 'daily_limit' ? "Today's free limit is used up." : 'Saathi could not be reached. Check the internet and try again.';

const tagFor = (r: TurnResult) =>
  r.source === 'template' ? `safety script${r.detectedBy === 'model' ? ' (model flagged)' : ''}` : r.source === 'fallback' ? 'safe fallback' : undefined;

export default function Talk() {
  // Opened by answering the daily call: Saathi speaks first, and the summary carries the ring's slot.
  const { from, slot } = useLocalSearchParams<{ from?: string; slot?: string }>();
  const [call] = useState(newCall);
  const [config, setConfig] = useState(DEMO_PROFILE);
  const [lines, setLines] = useState<Line[]>([{ who: 'saathi', text: greeting(DEMO_PROFILE.addressAs) }]);
  const record = useRef<CallRecord | null>(null);

  // On a paired phone, Saathi uses the profile the family wrote (the sample profile otherwise).
  useEffect(() => {
    pairedProfile().then((real) => {
      const c = real ?? DEMO_PROFILE;
      if (real) setConfig(real);
      setLines((l) => (l.length === 1 ? [{ who: 'saathi', text: greeting(c.addressAs) }] : l));
      if (from === 'call') speakHindi(greeting(c.addressAs), { rate: c.speech.rate });
    });
  }, [from]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [speak, setSpeak] = useState(Platform.OS !== 'web');

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const onScreen = useRef(true);
  const list = useRef<ScrollViewInstance>(null);

  // Leaving the screen silences Saathi and turns the microphone off.
  useFocusEffect(
    useCallback(() => {
      onScreen.current = true;
      return () => {
        onScreen.current = false;
        Speech.stop();
        // The conversation is over: save the day's summary for the family.
        if (record.current) void saveCall(record.current, slot, config.privateNames);
        if (from === 'call') Ring?.releaseLockScreen(); // a call answered on the lock screen ends there
        record.current = null;
        if (recorder.isRecording) recorder.stop().catch(() => {});
        setRecording(false);
      };
    }, [recorder, slot, from, config.privateNames]),
  );

  const reply = async (text: string) => {
    setBusy(true);
    setLines((l) => [...l, { who: 'parent', text }]);
    try {
      const r = await runTurn(call, text, config, { partOfDay: partOfDay(new Date().getHours()), medicinesDue: [], memories: [], notes: [], minutesLeft: 5 }, proxyLlm);
      setLines((l) => [...l, { who: 'saathi', text: r.reply, tag: tagFor(r) }]);
      if (speak && onScreen.current) speakHindi(r.reply, { rate: config.speech.rate }); // a late reply stays silent
      const turn = addTurn(record.current ?? newRecord(Date.now()), r, text);
      record.current = turn.record;
      if (turn.newAlerts.length) void raiseAlerts(turn.newAlerts); // safety alerts go up straight away
    } catch (e) {
      setLines((l) => [...l, { who: 'saathi', text: friendly(e), tag: 'error' }]);
    } finally {
      setBusy(false);
    }
  };

  const send = () => {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft('');
    reply(text);
  };

  // Tap to talk: first tap records, second tap stops and sends the turn.
  const toggleMic = async () => {
    if (busy) return;
    if (!recording) {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setLines((l) => [...l, { who: 'saathi', text: 'Please allow the microphone so Saathi can hear you.', tag: 'error' }]);
        return;
      }
      Speech.stop(); // never record Saathi's own voice
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
      return;
    }
    setRecording(false);
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    const uri = recorder.uri;
    if (!uri) return;
    setBusy(true);
    try {
      const text = await transcribe(uri);
      setBusy(false);
      if (text) reply(text);
      else setLines((l) => [...l, { who: 'saathi', text: 'माफ़ कीजिए, सुनाई नहीं दिया। एक बार फिर बोलिए।', tag: 'heard nothing' }]);
    } catch (e) {
      setBusy(false);
      setLines((l) => [...l, { who: 'saathi', text: friendly(e), tag: 'error' }]);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Android draws under the keyboard (edge to edge), so padding is needed there too. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            साथी से बात
          </Text>
          <View style={styles.speakRow}>
            <Text style={styles.small}>Read aloud</Text>
            <Switch value={speak} onValueChange={setSpeak} accessibilityLabel="Read Saathi's replies aloud" />
          </View>
        </View>
        <ScrollView
          ref={list}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          onLayout={() => list.current?.scrollToEnd({ animated: false })} // the keyboard opening keeps the latest line in view
        >
          {lines.map((l, i) => (
            <View key={i} style={[styles.bubble, l.who === 'parent' ? styles.parent : styles.saathi]}>
              <Text style={styles.text}>{l.text}</Text>
              {l.tag ? <Text style={styles.tag}>{l.tag}</Text> : null}
            </View>
          ))}
          {busy ? <Text style={styles.small}>साथी सोच रही है…</Text> : null}
        </ScrollView>
        <Button
          mode="parent"
          variant={recording ? 'dark' : 'answer'}
          label={recording ? 'रोकिए · Stop and send' : 'बोलिए · Tap and speak'}
          hint={recording ? 'Stops recording and sends what you said' : 'Starts listening'}
          onPress={toggleMic}
          style={{ marginHorizontal: space.md }}
        />
        {recording ? <Text style={[styles.small, { textAlign: 'center' }]}>सुन रही हूँ… बोलते रहिए</Text> : null}
        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={send}
            placeholder="Amma ki tarah likhiye… (e.g. aaj park gayi thi)"
            placeholderTextColor={palette.inkSoft}
            accessibilityLabel="Your message to Saathi"
            style={styles.input}
            returnKeyType="send"
          />
          <Button label="Send" onPress={send} />
        </View>
        <Button label="Back" variant="quiet" onPress={() => router.back()} style={{ margin: space.md, marginTop: 0 }} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const d = density.family;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.paper },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space.md },
  title: { fontFamily: fonts.extrabold, fontSize: d.title, color: palette.ink },
  speakRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  list: { padding: space.md, gap: space.sm },
  bubble: { maxWidth: '85%', borderRadius: radius.md, padding: space.md, gap: 4 },
  parent: { alignSelf: 'flex-end', backgroundColor: palette.peacockSoft },
  saathi: { alignSelf: 'flex-start', backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.sandDeep },
  text: { fontFamily: fonts.regular, fontSize: density.parent.body - 2, lineHeight: (density.parent.body - 2) * 1.4, color: palette.ink },
  tag: { fontFamily: fonts.semibold, fontSize: 13, color: palette.terracotta },
  small: { fontFamily: fonts.medium, fontSize: 14, color: palette.inkSoft },
  composer: { flexDirection: 'row', gap: space.sm, padding: space.md, alignItems: 'center' },
  input: {
    flex: 1,
    minHeight: 52,
    borderWidth: 2,
    borderColor: palette.control,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    backgroundColor: palette.surface,
    fontFamily: fonts.regular,
    fontSize: 17,
    color: palette.ink,
  },
});
