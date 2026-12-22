import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { BookOpen, Printer, Send, Share2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { myElder } from '@/backend/pairing';
import { shareOrPrint } from '@/family/share';
import { bookHtml, bookText, bookTitle, SAMPLE_STORIES, storyText } from '@/stories/book';
import { MAX_QUESTION, QUESTION_IDEAS, questionProblem, storyStatus } from '@/stories/check';
import { askQuestion, listStories, removeStory, type StoryRow } from '@/stories/stories';
import { BackLink, Body, Button, Card, Field, Label, Screen, Title } from '@/ui/components';
import { density, fonts, palette, radius, space } from '@/ui/tokens';

// "Ask Papa": the family sends a question; Saathi asks it in the next call, says
// who it is from and that the answer goes back to them, and the answer comes
// back here in the parent's own words. Answered ones make a book to share.

const F = density.family;
const FROM_KEY = 'haalchaal.noteFrom';

type Elder = { id: string; name: string; addressAs: string };

const STATUS = {
  waiting: 'Saathi asks in the next call',
  asked_again: 'Asked once; Saathi will ask again another day',
  resting: 'Asked twice without a story. That is fine: some memories come back later.',
} as const;

const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export default function Stories() {
  const [elder, setElder] = useState<Elder | null | undefined>(undefined);
  const [stories, setStories] = useState<StoryRow[]>([]);
  const [from, setFrom] = useState('');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async (id: string) => setStories(await listStories(id).catch(() => [])), []);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      void (async () => {
        const e = await myElder().catch(() => null);
        const saved = await AsyncStorage.getItem(FROM_KEY).catch(() => null);
        if (!live) return;
        setElder(e ? { id: e.id, name: e.name || e.addressAs || 'Your parent', addressAs: e.addressAs || 'your parent' } : null);
        if (saved) setFrom(saved);
        if (e) void refresh(e.id);
        else setStories(SAMPLE_STORIES);
      })();
      return () => {
        live = false;
      };
    }, [refresh]),
  );

  const back = <BackLink label="Today" fallback="/family" />;
  if (elder === undefined) return <Screen>{back}</Screen>;

  const sample = elder === null;
  const addressAs = elder?.addressAs ?? 'Amma';
  const name = elder?.name ?? 'Kamla Devi';
  const told = stories.filter((s) => s.answer);
  const open = stories.filter((s) => !s.answer);
  const problem = question.trim() ? questionProblem(question) : null;

  const send = async () => {
    if (!elder) return;
    setBusy(true);
    setMessage(null);
    try {
      await askQuestion(elder.id, from, question);
      await AsyncStorage.setItem(FROM_KEY, from.trim()).catch(() => {});
      setQuestion('');
      setMessage(`Sent. Saathi asks ${addressAs} in the next call, and says it is from you.`);
      await refresh(elder.id);
    } catch (e) {
      setMessage(e instanceof Error && e.message ? e.message : 'Could not send. Check the connection and try again.');
    }
    setBusy(false);
  };

  const remove = async (id: string) => {
    if (!elder) return;
    await removeStory(id).catch(() => {});
    await refresh(elder.id);
  };

  return (
    <Screen>
      {back}
      <Title>{`${addressAs}'s stories`}</Title>
      <Body soft>{`Send ${addressAs} a question about their life. Saathi asks it in the next call, says it is from you, and brings the answer back here in ${addressAs}'s own words.`}</Body>
      {sample ? (
        <Card tone="sand">
          <Body>A sample family. Sign in and link your parent’s phone to ask your own questions.</Body>
        </Card>
      ) : null}

      {sample ? null : (
        <Card style={{ gap: space.sm }}>
          <Field label={`Your name, as ${addressAs} says it`} placeholder="Rohit, Beta, Chhoti" value={from} onChangeText={setFrom} maxLength={40} />
          <Field
            label="Your question"
            placeholder="Aapki pehli naukri kaisi thi?"
            value={question}
            onChangeText={setQuestion}
            maxLength={MAX_QUESTION}
            multiline
          />
          {problem ? <Body style={{ color: palette.danger }}>{problem}</Body> : null}
          <Label>Ideas</Label>
          <View style={styles.ideas}>
            {QUESTION_IDEAS.map((q) => (
              <Pressable key={q} accessibilityRole="button" accessibilityHint="Puts this question in the box" onPress={() => setQuestion(q)} style={({ pressed }) => [styles.idea, pressed && { backgroundColor: palette.sand }]}>
                <Text style={styles.ideaText}>{q}</Text>
              </Pressable>
            ))}
          </View>
          <Body soft>Write it the way you would say it to them: Hindi or Hinglish works best. Saathi reads it out exactly as written.</Body>
          <Button label={busy ? 'Sending…' : 'Send the question'} icon={<Send color={palette.white} size={18} />} onPress={() => void send()} disabled={busy || !question.trim() || !!problem} />
          {message ? <Body>{message}</Body> : null}
        </Card>
      )}

      {told.length ? (
        <Button
          label={Platform.OS === 'web' ? 'Print the story book' : 'Share the story book'}
          variant="secondary"
          icon={Platform.OS === 'web' ? <Printer color={palette.white} size={20} /> : <BookOpen color={palette.white} size={20} />}
          hint="Every answered story, in their own words"
          onPress={() => shareOrPrint(bookTitle(name), bookText(name, stories), bookHtml(name, stories)).catch(() => {})}
        />
      ) : null}

      {told.map((s, i) => (
        <Animated.View key={s.id} entering={FadeInDown.delay(i * 60).duration(350)}>
          <Card style={{ gap: space.sm }}>
            <Text style={styles.question}>{`“${s.question}”`}</Text>
            <View style={styles.answer}>
              <Text style={styles.answerText}>{s.answer}</Text>
            </View>
            <Text style={styles.meta}>{[s.from_name ? `Asked by ${s.from_name}` : null, s.answered_at ? `told ${when(s.answered_at)}` : null].filter(Boolean).join(' · ')}</Text>
            <Button label="Share this story" variant="quiet" icon={<Share2 color={palette.ink} size={18} />} onPress={() => shareOrPrint(bookTitle(name), storyText(name, s), bookHtml(name, [s])).catch(() => {})} />
          </Card>
        </Animated.View>
      ))}

      {open.length ? (
        <Card style={{ gap: space.sm }}>
          <Label>Waiting for a call</Label>
          {open.map((s) => {
            const st = storyStatus(s);
            return (
              <View key={s.id} style={styles.pending}>
                <Text style={styles.pendingQ}>{`“${s.question}”`}</Text>
                <Text style={styles.meta}>{st === 'answered' ? '' : STATUS[st]}</Text>
                {sample ? null : (
                  <Pressable accessibilityRole="button" onPress={() => void remove(s.id)} style={styles.remove}>
                    <Text style={styles.removeText}>Remove</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </Card>
      ) : null}

      {!sample && !stories.length ? (
        <Card tone="sand">
          <Body>{`No questions yet. Start with an easy, happy one: a festival, their village, how they met. A story ${addressAs} tells is one you keep.`}</Body>
        </Card>
      ) : null}
      <Body soft>Saathi never asks about money or medicines this way, and stops if the conversation turns to something serious. What they say in that moment is never put in the book.</Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  idea: { borderWidth: 1, borderColor: palette.sandDeep, borderRadius: radius.lg, paddingVertical: space.xs, paddingHorizontal: space.sm, minHeight: 44, justifyContent: 'center' },
  ideaText: { fontFamily: fonts.medium, fontSize: F.caption + 1, color: palette.ink },
  question: { fontFamily: fonts.bold, fontSize: F.body + 1, lineHeight: (F.body + 1) * 1.35, color: palette.ink },
  answer: { borderLeftWidth: 3, borderLeftColor: palette.terracotta, paddingLeft: space.md },
  answerText: { fontFamily: fonts.regular, fontSize: F.body + 1, lineHeight: (F.body + 1) * 1.6, color: palette.ink },
  meta: { fontFamily: fonts.medium, fontSize: F.caption, color: palette.inkSoft },
  pending: { gap: 2, paddingTop: space.xs, borderTopWidth: 1, borderTopColor: palette.sandDeep },
  pendingQ: { fontFamily: fonts.semibold, fontSize: F.body, color: palette.ink },
  remove: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: space.xs },
  removeText: { fontFamily: fonts.semibold, fontSize: 15, color: palette.danger },
});
