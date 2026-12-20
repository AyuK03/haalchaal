import { router } from 'expo-router';
import { Platform, StyleSheet, Text } from 'react-native';

import { resetThisPhone } from '@/backend/pairing';
import { MissedCallNotice } from '@/ring/MissedCallNotice';
import { Body, Button, Card, Screen } from '@/ui/components';
import { density, fonts, palette, space } from '@/ui/tokens';

// Demo and testing hub: every screen, reachable from "Explore the demo" on the welcome screen.
export default function Demo() {
  return (
    <Screen>
      <Text accessibilityRole="header" style={styles.brand}>
        हालचाल
      </Text>
      <Text style={styles.title}>HaalChaal</Text>
      <Body soft>A daily Hindi voice companion for elderly parents living alone, and a calm view for their family.</Body>

      <Card style={{ gap: space.sm }}>
        <Text style={styles.cardTitle}>साथी रोज़ हालचाल पूछेगी</Text>
        <Body>Saathi will call every day, ask about the day in Hindi, and keep the family close.</Body>
      </Card>

      <MissedCallNotice />
      <Button label="Talk to Saathi (type)" variant="answer" onPress={() => router.push('/talk')} />
      <Button label="Parent home (preview)" variant="primary" onPress={() => router.push('/parent')} />
      <Button label="Family app (preview)" variant="secondary" onPress={() => router.push('/family')} />
      <Button label="Pair a parent's phone (family)" variant="secondary" onPress={() => router.push('/family/pair')} />
      <Button label="Link this phone to a family (parent)" variant="quiet" onPress={() => router.push('/pair')} />
      <Button label="Preview the call screen" variant="answer" onPress={() => router.push('/call')} />
      {Platform.OS === 'android' ? (
        <>
          <Button label="Daily call setup" variant="primary" onPress={() => router.push('/daily-call')} hint="Phone settings, call times and a test ring" />
          <Button label="Daily ring test" variant="secondary" onPress={() => router.push('/ring-test')} hint="Check that the daily call rings on time" />
        </>
      ) : (
        <Body soft>The daily ring test runs in the Android app.</Body>
      )}
      <Button
        label="Start over on this phone"
        variant="quiet"
        hint="Signs out and shows the parent or family choice again"
        onPress={async () => {
          await resetThisPhone();
          router.replace('/');
        }}
      />
      <Text style={styles.note}>Early build: more screens are on the way.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { fontFamily: fonts.extrabold, fontSize: 56, lineHeight: 72, color: palette.terracotta, marginTop: space.xl },
  title: { fontFamily: fonts.bold, fontSize: density.family.title, color: palette.ink },
  cardTitle: { fontFamily: fonts.bold, fontSize: density.parent.lead, color: palette.ink },
  note: { fontFamily: fonts.medium, fontSize: density.family.caption, color: palette.inkSoft },
});
