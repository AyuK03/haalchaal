import * as Haptics from 'expo-haptics';
import { Redirect, router, useFocusEffect } from 'expo-router';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ChevronRight, MapPin, MessageCircle, Moon, Sparkles, Sun, Sunset } from 'lucide-react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Ring } from '../../modules/haalchaal-ring';
import { cachedCareProfile } from '@/backend/profile';
import { HelpButton } from '@/help/HelpButton';
import { PersonPhoto } from '@/people/PersonPhoto';
import { photoUrls } from '@/people/photos';
import { SAMPLE_PEOPLE, type Person } from '@/people/who';
import { NoteCard } from '@/notes/NoteCard';
import { useConsentGate } from '@/trust/ConsentGate';
import { UpdateBanner } from '@/update/UpdateBanner';
import { Button, Card, Screen, Title } from '@/ui/components';
import { display, partOfDay } from '@/ui/time';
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
    weekday: now.toLocaleDateString('hi-IN', { weekday: 'long' }),
    dayMonth: now.toLocaleDateString('hi-IN', { day: 'numeric', month: 'long' }),
    part: partOfDay(`${pad(now.getHours())}:${pad(now.getMinutes())}`),
    next: later ?? times[0],
    tomorrow: !later,
  };
}

const PART_ICON = { morning: Sun, afternoon: Sun, evening: Sunset, night: Moon } as const;

/** The day, date and time of day, big and always there: a sense of time is often the first thing to slip. */
function DayCard({ weekday, dayMonth, part }: { weekday: string; dayMonth: string; part: { hi: string; en: string } }) {
  const Icon = PART_ICON[part.en as keyof typeof PART_ICON] ?? Sun;
  const line = `आज ${weekday}, ${dayMonth} है। अभी ${part.hi} है।`;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={line} accessibilityHint="Says today's day and date aloud" onPress={() => speakHindi(line)}>
      {({ pressed }) => (
        <Card tone="sand" style={pressed ? { ...styles.day, opacity: 0.85 } : styles.day}>
          <View style={styles.dayIcon}>
            <Icon color={palette.ink} size={36} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.weekday}>{weekday}</Text>
            <Text style={styles.dayMonth}>{`${dayMonth} · ${part.hi}`}</Text>
          </View>
        </Card>
      )}
    </Pressable>
  );
}

/** "अपने लोग": up to three family faces and a way to the full board. */
function PeopleButton({ people, urls, onPress }: { people: Person[]; urls: Record<string, string>; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="अपने लोग" accessibilityHint="Shows the family's photos and says who each one is" onPress={onPress}>
      {({ pressed }) => (
        <Card style={pressed ? { ...styles.people, backgroundColor: palette.sand } : styles.people}>
          <View style={styles.faces}>
            {people.slice(0, 3).map((x, i) => (
              <View key={`${x.name}-${i}`} style={[styles.face, i > 0 && { marginLeft: -18 }]}>
                <PersonPhoto name={x.name} path={x.photoUri} url={x.photoUri ? urls[x.photoUri] : undefined} size={56} />
              </View>
            ))}
          </View>
          <Text style={styles.peopleLabel}>अपने लोग</Text>
          <ChevronRight color={palette.inkSoft} size={30} />
        </Card>
      )}
    </Pressable>
  );
}

export default function ParentHome() {
  const [today, setToday] = useState(readToday);
  const [playing, setPlaying] = useState(false);
  const [name, setName] = useState('अम्मा');
  const [paired, setPaired] = useState(false);
  const [people, setPeople] = useState<Person[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    pairedName().then((n) => n && setName(n));
    pairedElderId().then((id) => setPaired(!!id));
  }, []);

  // Back from the call-time setup: show the new next call. The family may have added faces since.
  useFocusEffect(
    useCallback(() => {
      setToday(readToday());
      void (async () => {
        const [profile, elder] = await Promise.all([cachedCareProfile().catch(() => null), pairedElderId()]);
        const list = elder ? (profile?.people ?? []) : SAMPLE_PEOPLE;
        setPeople(list);
        const paths = list.slice(0, 3).map((x) => x.photoUri).filter((x): x is string => !!x);
        if (paths.length) setUrls(await photoUrls(paths).catch(() => ({})));
      })();
    }, []),
  );

  // The part of the day moves on while the screen stays open.
  useEffect(() => {
    const tick = setInterval(() => setToday(readToday()), 60_000);
    return () => clearInterval(tick);
  }, []);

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
        <Animated.View entering={FadeIn.duration(400)} style={{ marginTop: space.md, gap: P.gap }}>
          <Title mode="parent">नमस्ते, {name}</Title>
          <DayCard weekday={today.weekday} dayMonth={today.dayMonth} part={today.part} />
        </Animated.View>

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

        {people.length ? (
          <Animated.View entering={FadeInDown.delay(120).duration(400)}>
            <PeopleButton
              people={people}
              urls={urls}
              onPress={() => {
                if (playing) stopNote();
                router.push('/people');
              }}
            />
          </Animated.View>
        ) : null}

        <Animated.View entering={FadeInDown.delay(180).duration(400)}>
          <Button
            mode="parent"
            variant="answer"
            label="खेल और आराम"
            hint="A picture-matching game and a calm breathing minute"
            icon={<Sparkles color={palette.white} size={28} />}
            onPress={() => {
              if (playing) stopNote();
              router.push('/play');
            }}
            style={{ minHeight: 80 }}
          />
        </Animated.View>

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
  day: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  dayIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center' },
  weekday: { fontFamily: fonts.bold, fontSize: P.title, lineHeight: P.title * 1.3, color: palette.ink },
  dayMonth: { fontFamily: fonts.semibold, fontSize: P.body, lineHeight: P.body * 1.3, color: palette.inkSoft },
  people: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 96 },
  faces: { flexDirection: 'row' },
  face: { borderRadius: 30, borderWidth: 3, borderColor: palette.surface },
  peopleLabel: { flex: 1, fontFamily: fonts.bold, fontSize: P.body + 2, lineHeight: (P.body + 2) * 1.3, color: palette.ink },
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
