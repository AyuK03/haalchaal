import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Ring } from '../../modules/haalchaal-ring';
import { APK_URL } from '@/backend/config';
import { cachedCareProfile } from '@/backend/profile';
import { PhoneChecklist, type Readiness } from '@/ring/PhoneChecklist';
import { cleanTimes, inWords, MAX_CALLS, nextCall, tooClose } from '@/ring/schedule';
import { Body, Button, Card, Label, Screen, Title } from '@/ui/components';
import { display, label } from '@/ui/time';
import { playSound } from '@/ui/sounds';
import { TimePicker } from '@/ui/TimePicker';
import { density, fonts, palette, radius, space } from '@/ui/tokens';
import { HomePinStep } from '@/whereami/HomePin';

const DEFAULT_TIMES = ['10:30', '19:00'];
const TEST_SECONDS = 60;
const SUGGESTED = ['19:00', '10:30', '16:00', '08:00', '13:00']; // first one that fits is offered for a new call

const read = () => (Ring ? { status: Ring.getStatus(), saved: Ring.getDailyTimes(), now: Date.now() } : null);
const sameTimes = (a: string[], b: string[]) => cleanTimes(a).join() === cleanTimes(b).join();

/** "शाम 7:00" for the big readouts. */
const spoken = (t: string) => {
  const d = display(t);
  return `${d.hi} ${d.clock}`;
};

/**
 * Daily call setup on the parent's phone, in three steps: get the phone ready, choose the
 * call times, and try a ring. A summary at the top says whether everything is set.
 */
export default function DailyCall() {
  const [snap, setSnap] = useState(read);
  const [times, setTimes] = useState<string[]>(() => (snap?.saved.length ? snap.saved : DEFAULT_TIMES));
  const [readiness, setReadiness] = useState<Readiness>({ done: 0, total: 5 });
  const [testAt, setTestAt] = useState<number | null>(null);
  const [savedNote, setSavedNote] = useState(false);

  const refresh = useCallback(() => setSnap(read()), []);

  // A phone with no calls yet starts from the times the family chose in the care profile.
  useEffect(() => {
    if (read()?.saved.length) return;
    cachedCareProfile()
      .then((p) => p?.callTimes.length && setTimes(cleanTimes(p.callTimes)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    // Every second while a test ring counts down, otherwise twice a minute for "next call in".
    const timer = setInterval(refresh, testAt ? 1000 : 30_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [refresh, testAt]);

  if (!Ring || !snap) {
    return (
      <Screen>
        <Title>रोज़ का फ़ोन</Title>
        <Body soft>Daily call setup</Body>
        <Card tone="sand" style={{ gap: space.sm }}>
          <Body>Saathi&apos;s daily call rings from the Android app. Install it on the parent&apos;s phone and open this page there.</Body>
          <Button label="Download the app" onPress={() => Linking.openURL(APK_URL)} />
        </Card>
        <Button label="Back" variant="quiet" onPress={() => router.back()} />
      </Screen>
    );
  }

  const { status, saved, now } = snap;
  const dirty = !sameTimes(times, saved);
  const close = tooClose(times);
  const next = saved.length ? nextCall(saved, new Date(now)) : null;
  const allReady = readiness.done === readiness.total;
  const testLeft = testAt ? Math.max(0, Math.round((testAt - now) / 1000)) : 0;

  const save = () => {
    Ring?.setDailyTimes(cleanTimes(times));
    setTimes(cleanTimes(times));
    setSavedNote(true);
    playSound('success', 0.7);
    refresh();
  };

  const testRing = () => {
    if (Ring) setTestAt(Ring.scheduleTest(TEST_SECONDS));
    refresh();
  };

  return (
    <Screen>
      <Title>रोज़ का फ़ोन</Title>
      <Body soft>Daily call setup · set once, then Saathi rings by itself every day</Body>

      {/* Summary: one glance says whether the daily call will ring */}
      <Card tone={allReady && next && !dirty ? 'leaf' : 'sand'} style={styles.summary}>
        {next && !dirty ? (
          <>
            <Text style={styles.summaryLabel}>अगला कॉल · Next call</Text>
            <Text style={styles.summaryBig}>{spoken(next.time)}</Text>
            <Text style={styles.summarySub}>
              {inWords(next.inMinutes).hi} · {inWords(next.inMinutes).en}
            </Text>
          </>
        ) : (
          <Text style={styles.summaryBig}>{saved.length ? 'Save the new times' : 'Not set yet'}</Text>
        )}
        <View style={styles.progressRow}>
          <View style={styles.track} accessible accessibilityLabel={`${readiness.done} of ${readiness.total} phone settings ready`}>
            <View style={[styles.fill, { width: `${(readiness.done / readiness.total) * 100}%` }]} />
          </View>
          <Text style={styles.progressText}>
            {allReady ? 'Phone ready ✓' : `Phone: ${readiness.done} of ${readiness.total} ready`}
          </Text>
        </View>
      </Card>

      <Label>1 · फ़ोन तैयार करें · Get the phone ready</Label>
      <PhoneChecklist status={status} onChange={setReadiness} />

      <Label>2 · कॉल का समय · Call times</Label>
      {times.map((t, i) => (
        <View key={i} style={{ gap: space.xs }}>
          <TimePicker title={`कॉल ${i + 1} · Call ${i + 1}`} value={t} onChange={(v) => setTimes(times.map((x, j) => (j === i ? v : x)))} />
          {times.length > 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove call ${i + 1} at ${label(t)}`}
              onPress={() => setTimes(times.filter((_, j) => j !== i))}
              style={styles.remove}
            >
              <Text style={styles.removeText}>हटाएँ · Remove this call</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
      {times.length < MAX_CALLS ? (
        <Button
          label="+ एक और कॉल · Add a call"
          variant="quiet"
          onPress={() => setTimes([...times, SUGGESTED.find((c) => !times.includes(c) && !tooClose([...times, c])) ?? '16:00'])}
        />
      ) : null}
      {close ? (
        <Card tone="sand">
          <Body>
            {label(close[0])} and {label(close[1])} are less than an hour apart. Two calls so close can feel like too much; please space them out.
          </Body>
        </Card>
      ) : null}
      <Button label={dirty ? 'समय सेव करें · Save call times' : 'Saved ✓'} variant={dirty ? 'primary' : 'quiet'} onPress={save} />
      {savedNote && !dirty && next ? (
        <Card tone="leaf">
          <Body>
            Saved. Saathi will ring every day at {cleanTimes(saved).map(label).join(' and ')}. The next call is {inWords(next.inMinutes).en}.
          </Body>
        </Card>
      ) : null}

      <Label>3 · आज़माएँ · Try it</Label>
      {testAt && testLeft > 0 ? (
        <Card tone="peacock" style={{ gap: space.xs, alignItems: 'center' }}>
          <Text style={styles.countdown}>
            0:{String(testLeft).padStart(2, '0')}
          </Text>
          <Body>फ़ोन लॉक करें। साथी का फ़ोन बजेगा। · Lock the phone now; Saathi will ring.</Body>
        </Card>
      ) : (
        <>
          <Body soft>A test ring in one minute shows exactly what the parent will see and hear.</Body>
          <Button label="1 मिनट में बजाएँ · Ring in 1 minute" variant="secondary" onPress={testRing} />
          {testAt ? <Body soft>Did it ring? If not, check the settings above that are not green.</Body> : null}
        </>
      )}

      <Label>4 · घर · Home</Label>
      <HomePinStep />

      <Button label="Ring test over 5 days" variant="quiet" onPress={() => router.push('/ring-test')} />
      <Button label="वापस · Back" variant="quiet" onPress={() => (router.canGoBack() ? router.back() : router.replace('/parent'))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { gap: space.xs, alignItems: 'center', paddingVertical: space.lg },
  summaryLabel: { fontFamily: fonts.bold, fontSize: 16, color: palette.inkSoft, letterSpacing: 0.4 },
  summaryBig: { fontFamily: fonts.extrabold, fontSize: density.parent.display, lineHeight: density.parent.display + 10, color: palette.ink },
  summarySub: { fontFamily: fonts.semibold, fontSize: 18, color: palette.ink },
  progressRow: { width: '100%', gap: space.xs, marginTop: space.sm, alignItems: 'center' },
  track: { width: '100%', height: 10, borderRadius: radius.pill, backgroundColor: palette.sandDeep, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: palette.leaf },
  progressText: { fontFamily: fonts.bold, fontSize: 15, color: palette.ink },
  remove: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  removeText: { fontFamily: fonts.semibold, fontSize: 15, color: palette.danger },
  countdown: { fontFamily: fonts.extrabold, fontSize: 56, lineHeight: 64, color: palette.ink },
});
