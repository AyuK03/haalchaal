import { router, useFocusEffect } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { loadCareProfile, type ProfileDoc } from '@/family/profile';
import { SECTIONS, sectionSummary, type Section } from '@/profile/sections';
import { BackLink, Body, Card, Screen, Title } from '@/ui/components';
import { density, fonts, palette, radius, space } from '@/ui/tokens';

const F = density.family;

/** The care profile at a glance: each section with a line about it, tap to edit. */
export default function ProfileOverview() {
  const [doc, setDoc] = useState<ProfileDoc | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadCareProfile()
        .then(setDoc)
        .catch(() => setFailed(true));
    }, []),
  );

  const who = doc?.profile.elder.addressAs ?? 'your parent';

  return (
    <Screen>
      <BackLink label="Today" fallback="/family" />
      <Title>Care profile</Title>
      <Body soft>What Saathi knows, medicines, and who Help calls.</Body>
      {failed ? (
        <Card tone="sand">
          <Body>Sign in to set up your parent&apos;s care profile. If you are signed in, check the connection and try again.</Body>
        </Card>
      ) : null}
      {doc === null ? (
        <Card tone="sand">
          <Body>Add your parent first, from “Pair a parent’s phone”.</Body>
        </Card>
      ) : null}
      {doc ? (
        <>
          {doc.canEdit ? null : (
            <Card tone="sand">
              <Body>Only a family admin can change the profile. You can read it here.</Body>
            </Card>
          )}
          {(Object.keys(SECTIONS) as Section[]).map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              accessibilityLabel={`${SECTIONS[s]}: ${sectionSummary(s, doc.profile)}`}
              onPress={() => router.push({ pathname: '/family/profile/[section]', params: { section: s } })}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: palette.sand }]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.rowTitle}>{SECTIONS[s]}</Text>
                <Text style={styles.rowSummary}>{sectionSummary(s, doc.profile)}</Text>
              </View>
              <ChevronRight color={palette.inkSoft} size={22} />
            </Pressable>
          ))}
          <Body soft>
            {`Changes reach ${who}'s phone the next time it is online and the app wakes: when it is opened, or when a call or reminder rings. There is no instant push yet, so a phone that is off or offline gets them later.`}
          </Body>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: F.touch,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.sandDeep,
    backgroundColor: palette.surface,
  },
  rowTitle: { fontFamily: fonts.bold, fontSize: F.lead, color: palette.ink },
  rowSummary: { fontFamily: fonts.regular, fontSize: F.body - 1, lineHeight: (F.body - 1) * F.lineHeight, color: palette.inkSoft },
});
