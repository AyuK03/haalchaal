import * as Speech from 'expo-speech';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { newCall, runTurn, type TurnResult } from '@/agent/turn';
import { ProxyError, proxyLlm } from '@/backend/llm';
import { compileProfile } from '@/profile/compile';
import { Button } from '@/ui/components';
import { density, fonts, palette, radius, space } from '@/ui/tokens';

// Talk to Saathi by typing: the real conversation engine end to end (safety
// checks, the model through the server proxy, output checks, fallback).
// Speech in and out comes with the voice build; replies can be read aloud now.

const DEMO_PROFILE = compileProfile({
  elder: { name: 'Kamla Devi', addressAs: 'Amma' },
  routines: [{ label: 'shaam ki walk', when: 'evening' }],
  interests: ['cricket', 'purane gaane', 'khana banana'],
  people: [{ name: 'Rohit', relation: 'beta' }, { name: 'Mrs Verma', relation: 'padosi' }],
});

type Line = { who: 'parent' | 'saathi'; text: string; tag?: string };

const tagFor = (r: TurnResult) =>
  r.source === 'template' ? `safety script${r.detectedBy === 'model' ? ' (model flagged)' : ''}` : r.source === 'fallback' ? 'safe fallback' : undefined;

export default function Talk() {
  const [call] = useState(newCall);
  const [lines, setLines] = useState<Line[]>([{ who: 'saathi', text: 'नमस्ते अम्मा! आज दिन कैसा रहा?' }]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [speak, setSpeak] = useState(Platform.OS !== 'web');

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft('');
    setBusy(true);
    setLines((l) => [...l, { who: 'parent', text }]);
    try {
      const r = await runTurn(call, text, DEMO_PROFILE, { partOfDay: 'evening', medicinesDue: [], memories: [], notes: [], minutesLeft: 5 }, proxyLlm);
      setLines((l) => [...l, { who: 'saathi', text: r.reply, tag: tagFor(r) }]);
      if (speak) Speech.speak(r.reply, { language: 'hi-IN', rate: DEMO_PROFILE.speech.rate });
    } catch (e) {
      const why = e instanceof ProxyError && e.code === 'daily_limit' ? "Today's free limit is used up." : 'Saathi could not be reached. Check the internet and try again.';
      setLines((l) => [...l, { who: 'saathi', text: why, tag: 'error' }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            साथी से बात
          </Text>
          <View style={styles.speakRow}>
            <Text style={styles.small}>Read aloud</Text>
            <Switch value={speak} onValueChange={setSpeak} accessibilityLabel="Read Saathi's replies aloud" />
          </View>
        </View>
        <ScrollView contentContainerStyle={styles.list}>
          {lines.map((l, i) => (
            <View key={i} style={[styles.bubble, l.who === 'parent' ? styles.parent : styles.saathi]}>
              <Text style={styles.text}>{l.text}</Text>
              {l.tag ? <Text style={styles.tag}>{l.tag}</Text> : null}
            </View>
          ))}
          {busy ? <Text style={styles.small}>साथी सोच रही है…</Text> : null}
        </ScrollView>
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
