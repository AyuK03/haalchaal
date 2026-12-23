import * as Haptics from 'expo-haptics';
import { Redirect, router, useFocusEffect } from 'expo-router';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { MapPin, Phone, Puzzle } from 'lucide-react-native';

import { Ring } from '../../modules/haalchaal-ring';
import { cachedCareProfile } from '@/backend/profile';
import { HelpButton } from '@/help/HelpButton';
import { FaceGrid } from '@/people/FaceGrid';
import { photoUrls } from '@/people/photos';
import { SAMPLE_PEOPLE, type Person } from '@/people/who';
import { NoteCard } from '@/notes/NoteCard';
import type { CareProfile } from '@/profile/schema';
import { useConsentGate } from '@/trust/ConsentGate';
import { UpdateBanner } from '@/update/UpdateBanner';
import { Button, Card, Screen, Title } from '@/ui/components';
import { display, partOfDay } from '@/ui/time';
import { speakHindi } from '@/voice/hindi';
import { pairedElderId, pairedName } from '@/backend/pairing';
import { density, fonts, palette, space } from '@/ui/tokens';

// The parent's home: the greeting and today's date, one filled button to talk to
// Saathi, the family's faces, and Help pinned at the bottom. Everything else is quiet.

const P = density.parent;
const DEFAULT_TIMES = ['10:30', '19:00'];
const FACES_ON_HOME = 4;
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
    weekday: now.toLocaleDateString('hi-IN', { weekday: 'long' }),
    dayMonth: now.toLocaleDateString('hi-IN', { day: 'numeric', month: 'long' }),
    part: partOfDay(`${pad(now.getHours())}:${pad(now.getMinutes())}`),
    next: later ?? times[0],
    tomorrow: !later,
  };
}

export default function ParentHome() {
  const [today, setToday] = useState(readToday);
  const [playing, setPlaying] = useState(false);
  const [name, setName] = useState('अम्मा');
  const [paired, setPaired] = useState(false);
  const [profile, setProfile] = useState<CareProfile | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    pairedName().then((n) => n && setName(n));
  }, []);

  // Back from another screen: the next call may have moved, and the family may have added faces.
  useFocusEffect(
    useCallback(() => {
      setToday(readToday());
      void (async () => {
        const [p, elder] = await Promise.all([cachedCareProfile().catch(() => null), pairedElderId()]);
        setPaired(!!elder);
        setProfile(p);
        const list = (elder ? (p?.people ?? []) : SAMPLE_PEOPLE).slice(0, FACES_ON_HOME + 4);
        setPeople(list);
        const paths = list.slice(0, FACES_ON_HOME).map((x) => x.photoUri).filter((x): x is string => !!x);
        if (paths.length) setUrls(await photoUrls(paths).catch(() => ({})));
      })();
    }, []),
  );

  // The part of the day moves on while the screen stays open; Android keeps the app alive for days.
  useEffect(() => {
    const tick = setInterval(() => setToday(readToday()), 60_000);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && setToday(readToday()));
    return () => {
      clearInterval(tick);
      sub.remove();
    };
  }, []);

  useEffect(() => () => void Speech.stop(), []);

  const stopNote = () => {
    setPlaying(false);
    Speech.stop();
  };

  const toggleNote = () => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
    if (playing) return stopNote();
    setPlaying(true);
    const done = () => setPlaying(false);
    // No onStopped: a late stop event from a paused note would mark the replay as finished.
    speakHindi(NOTE, { onDone: done, onError: done });
  };

  const go = (href: '/talk' | '/where' | '/play' | '/people' | '/consent') => {
    if (playing) stopNote();
    router.push(href);
  };

  const consent = useConsentGate();
  // A linked phone asks the parent once before Saathi calls (src/app/consent.tsx). A "no" keeps
  // the home screen (faces, games, Help); only talking to Saathi waits for their yes.
  if (consent === 'needed') return <Redirect href="/consent" />;
  if (consent === 'loading') return <Screen>{null}</Screen>;

  const next = display(today.next);
  const nextLine = `साथी ${today.tomorrow ? 'कल ' : ''}${next.hi} ${next.clock.replace(/:00$/, '')} बजे फ़ोन करेगी`;
  const dateLine = `${today.weekday}, ${today.dayMonth} · ${today.part.hi}`;
  // "Where am I?" is for someone who gets lost: shown once the family has described home (and on a phone not linked yet).
  const showWhere = !paired || !!(profile?.home?.landmark || profile?.home?.address);

  return (
    <Screen style={{ gap: P.gap }} footer={<HelpButton onStart={stopNote} />}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`नमस्ते ${name}। आज ${today.weekday}, ${today.dayMonth}।`}
        accessibilityHint="Says today's day and date aloud"
        onPress={() => speakHindi(`आज ${today.weekday}, ${today.dayMonth} है। अभी ${today.part.hi} है।`)}
        style={{ marginTop: space.md }}
      >
        <Title mode="parent">नमस्ते, {name}</Title>
        <Text style={styles.date}>{dateLine}</Text>
      </Pressable>

      <Button mode="parent" variant="primary" label="साथी से बात करें" hint="Talk to Saathi now" icon={<Phone color={palette.white} size={30} />} onPress={() => go(consent === 'off' ? '/consent' : '/talk')} style={{ minHeight: 96 }} />

      {people.length ? (
        <View>
          <FaceGrid people={people.slice(0, FACES_ON_HOME)} urls={urls} profile={profile} size={104} />
          {people.length > FACES_ON_HOME ? (
            <Pressable accessibilityRole="button" onPress={() => go('/people')} style={styles.more}>
              <Text style={styles.moreText}>सब लोग देखें</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {paired ? <NoteCard onPlay={stopNote} /> : (
        <Card style={styles.note}>
          <View style={{ flex: 1 }}>
            <Text style={styles.noteTitle}>रोहित का संदेश</Text>
            <Text style={styles.noteStatus}>{playing ? 'चल रहा है…' : 'नया संदेश'}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'रोहित का संदेश रोकें' : 'रोहित का संदेश सुनें'} onPress={toggleNote} style={styles.playHit}>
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

      <View style={{ gap: space.sm }}>
        {showWhere ? (
          <Button mode="parent" variant="quiet" label="मैं कहाँ हूँ?" hint="Where am I? Says where you are and the way home" icon={<MapPin color={palette.ink} size={26} />} onPress={() => go('/where')} />
        ) : null}
        <Button mode="parent" variant="quiet" label="खेल और आराम" hint="A picture-matching game and a calm breathing minute" icon={<Puzzle color={palette.ink} size={26} />} onPress={() => go('/play')} />
      </View>

      <Text style={styles.next}>{nextLine}</Text>
      <UpdateBanner mode="parent" />
      {paired ? (
        <Pressable accessibilityRole="button" accessibilityHint="Saathi settings: privacy, turn Saathi off" onPress={() => go('/consent')} style={styles.more}>
          <Text style={styles.moreText}>साथी की सेटिंग</Text>
        </Pressable>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  date: { fontFamily: fonts.semibold, fontSize: P.body, lineHeight: P.body * 1.3, color: palette.inkSoft },
  next: { fontFamily: fonts.medium, fontSize: P.body, lineHeight: P.body * 1.3, color: palette.inkSoft },
  more: { minHeight: P.touch, justifyContent: 'center', alignSelf: 'flex-start' },
  moreText: { fontFamily: fonts.semibold, fontSize: P.body - 2, color: palette.peacock, textDecorationLine: 'underline' },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  noteTitle: { fontFamily: fonts.bold, fontSize: P.body, lineHeight: P.body * 1.3, color: palette.ink },
  noteStatus: { fontFamily: fonts.regular, fontSize: P.caption, lineHeight: P.caption * P.lineHeight, color: palette.inkSoft },
  playHit: { width: P.touch, height: P.touch, alignItems: 'center', justifyContent: 'center' },
  play: { width: PLAY_SIZE, height: PLAY_SIZE, borderRadius: PLAY_SIZE / 2, backgroundColor: palette.peacock, alignItems: 'center', justifyContent: 'center' },
});
