import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { pairedElderId } from '@/backend/pairing';
import { cachedCareProfile } from '@/backend/profile';
import { callNow } from '@/help/send';
import { PersonPhoto } from '@/people/PersonPhoto';
import { photoUrls } from '@/people/photos';
import { whoLine, SAMPLE_PEOPLE, type Person } from '@/people/who';
import type { CareProfile } from '@/profile/schema';
import { Body, Button, Screen, Title } from '@/ui/components';
import { density, fonts, palette, space } from '@/ui/tokens';
import { speakHindi } from '@/voice/hindi';

const P = density.parent;

const leave = () => {
  Speech.stop();
  if (router.canGoBack()) router.back();
  else router.replace('/parent');
};

/** A number to call: the person's own, or an emergency contact with the same name. */
const phoneFor = (x: Person, profile: CareProfile | null) =>
  x.phone ?? profile?.emergencyContacts.find((c) => c.name.trim().toLowerCase() === x.name.trim().toLowerCase())?.phone;

/**
 * "अपने लोग": the family's faces, big. A tap says who it is ("ये रोहित हैं। रिश्ता:
 * बेटा। लंदन में रहता है") for days when a face is hard to place, and offers a call.
 */
export default function People() {
  const [profile, setProfile] = useState<CareProfile | null>(null);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<Person | null>(null);

  useEffect(() => {
    void (async () => {
      const [p, elder] = await Promise.all([cachedCareProfile().catch(() => null), pairedElderId()]);
      setProfile(p);
      const list = elder ? (p?.people ?? []) : SAMPLE_PEOPLE;
      setPeople(list);
      const paths = list.map((x) => x.photoUri).filter((x): x is string => !!x);
      if (paths.length) setUrls(await photoUrls(paths).catch(() => ({})));
    })();
    return () => void Speech.stop();
  }, []);

  const show = (x: Person) => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
    setOpen(x);
    speakHindi(whoLine(x));
  };
  const close = () => {
    Speech.stop();
    setOpen(null);
  };

  return (
    <Screen style={{ gap: P.gap }}>
      <Title mode="parent">अपने लोग</Title>
      {people && !people.length ? (
        <Body mode="parent" soft>
          परिवार ने अभी किसी की फ़ोटो नहीं जोड़ी है। वे ऐप में “Important people” में जोड़ सकते हैं।
        </Body>
      ) : null}
      <View style={styles.grid}>
        {people?.map((x, i) => (
          <Animated.View key={`${x.name}-${i}`} entering={FadeInDown.delay(i * 70).duration(350)} style={styles.cell}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${x.name}${x.relation ? `, ${x.relation}` : ''}`}
              accessibilityHint="Says who this is"
              onPress={() => show(x)}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            >
              <PersonPhoto name={x.name} path={x.photoUri} url={x.photoUri ? urls[x.photoUri] : undefined} size={116} />
              <Text style={styles.name} numberOfLines={1}>
                {x.name}
              </Text>
              {x.relation ? (
                <Text style={styles.relation} numberOfLines={1}>
                  {x.relation}
                </Text>
              ) : null}
            </Pressable>
          </Animated.View>
        ))}
      </View>
      <View style={{ flex: 1 }} />
      <Button mode="parent" variant="quiet" label="वापस · Back" onPress={leave} />

      <Modal visible={!!open} animationType="fade" onRequestClose={close}>
        <SafeAreaView style={styles.sheet}>
          {open ? (
            <ScrollView contentContainerStyle={styles.sheetInner}>
              <Animated.View entering={ZoomIn.duration(300)}>
                <PersonPhoto name={open.name} path={open.photoUri} url={open.photoUri ? urls[open.photoUri] : undefined} size={220} />
              </Animated.View>
              <Text accessibilityRole="header" style={styles.bigName}>
                {open.name}
              </Text>
              {open.relation ? <Text style={styles.bigRelation}>{open.relation}</Text> : null}
              {open.about ? <Text style={styles.about}>{open.about}</Text> : null}
              <View style={{ gap: space.md, alignSelf: 'stretch', marginTop: space.md }}>
                {phoneFor(open, profile) ? (
                  <Button mode="parent" variant="answer" label={`📞 ${open.name} को फ़ोन करें`} hint={`Calls ${open.name}`} onPress={() => callNow(phoneFor(open, profile)!)} />
                ) : null}
                <Button mode="parent" variant="secondary" label="🔊 फिर से सुनें" hint="Says who this is again" onPress={() => speakHindi(whoLine(open))} />
                <Button mode="parent" variant="quiet" label="वापस · Back" onPress={close} />
              </View>
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space.xs },
  cell: { width: '50%', padding: space.xs },
  tile: {
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    borderRadius: 24,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.sandDeep,
    minHeight: P.touch * 2,
  },
  pressed: { transform: [{ scale: 0.97 }], backgroundColor: palette.sand },
  name: { fontFamily: fonts.bold, fontSize: P.body, lineHeight: P.body * 1.3, color: palette.ink },
  relation: { fontFamily: fonts.regular, fontSize: P.caption, lineHeight: P.caption * 1.4, color: palette.inkSoft },
  sheet: { flex: 1, backgroundColor: palette.paper },
  sheetInner: { alignItems: 'center', padding: space.lg, gap: space.sm },
  bigName: { fontFamily: fonts.bold, fontSize: P.title + 4, lineHeight: (P.title + 4) * 1.3, color: palette.ink, marginTop: space.md },
  bigRelation: { fontFamily: fonts.semibold, fontSize: P.body + 2, lineHeight: (P.body + 2) * 1.3, color: palette.inkSoft },
  about: { fontFamily: fonts.regular, fontSize: P.body, lineHeight: P.body * 1.45, color: palette.ink, textAlign: 'center' },
});
