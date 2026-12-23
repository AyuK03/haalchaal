import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';
import { Linking, PermissionsAndroid, Platform, StyleSheet, Text, View, type Permission } from 'react-native';

import { Ring } from '../../modules/haalchaal-ring';
import { cachedCareProfile } from '@/backend/profile';
import { callNow } from '@/help/send';
import { compileProfile } from '@/profile/compile';
import type { EmergencyContact } from '@/profile/schema';
import { raiseWhereAmI } from '@/sync/device';
import { HelpButton } from '@/help/HelpButton';
import { Body, Button, Card, Screen, Title } from '@/ui/components';
import { density, fonts, palette, space } from '@/ui/tokens';
import { speakHindi } from '@/voice/hindi';
import { homePin } from '@/whereami/home';
import { directionsUrl, whereAlert, whereAnswer, type Point } from '@/whereami/place';

const P = density.parent;
const LOCATION_MS = 10_000;
const NAME_MS = 4_000;
// A plain name: PermissionsAndroid.PERMISSIONS is undefined on web.
const FINE_LOCATION = 'android.permission.ACCESS_FINE_LOCATION' as Permission;

const within = <T,>(p: Promise<T>, ms: number, fallback: T) =>
  Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

type Found = { lines: string[]; home: Point | null; address?: string; contact: EmergencyContact | null };

const leave = () => {
  Speech.stop();
  if (router.canGoBack()) router.back();
  else router.replace('/parent');
};

/** Location, place name, home pin and the family's hints, gathered at once; the family is told. */
async function findOut(): Promise<Found & { rate?: number }> {
  if (!(await PermissionsAndroid.check(FINE_LOCATION).catch(() => false))) {
    await PermissionsAndroid.request(FINE_LOCATION).catch(() => null);
  }
  const [here, home, profile] = await Promise.all([
    within(Ring?.getLocation(LOCATION_MS) ?? Promise.resolve(null), LOCATION_MS + 1_000, null),
    homePin(),
    cachedCareProfile(),
  ]);
  const name = here && Ring ? await within(Ring.describePlace(here.lat, here.lng), NAME_MS, null) : null;
  const answer = whereAnswer({ here, home, name, landmark: profile?.home?.landmark, address: profile?.home?.address });
  void raiseWhereAmI(whereAlert(here, answer.distance)).catch(() => false);
  return {
    lines: answer.lines,
    home,
    address: profile?.home?.address,
    contact: profile?.emergencyContacts[0] ?? null,
    rate: profile ? compileProfile(profile).speech.rate : undefined,
  };
}

/** "मैं कहाँ हूँ?": where the parent is, how far and which way home is, in calm spoken Hindi. */
export default function WhereAmI() {
  const [found, setFound] = useState<Found | null>(null);
  const native = Platform.OS === 'android' && !!Ring;

  useEffect(() => {
    if (!native) return;
    let live = true;
    speakHindi('एक पल, मैं देख रही हूँ कि आप कहाँ हैं।');
    findOut()
      .catch((): Found => ({ lines: ['घबराइए नहीं। अभी जगह पता नहीं चल पाई।', 'मदद चाहिए तो पीछे जाकर मदद वाला बटन दबाइए।'], home: null, contact: null }))
      .then((f: Found & { rate?: number }) => {
        if (!live) return;
        setFound(f);
        Speech.stop();
        speakHindi(f.lines.join(' '), { rate: f.rate });
      });
    return () => {
      live = false;
      Speech.stop();
    };
  }, [native]);

  if (!native) {
    return (
      <Screen>
        <Title mode="parent">मैं कहाँ हूँ?</Title>
        <Card tone="sand" style={{ gap: space.sm }}>
          <Body mode="parent">यह सुविधा माता-पिता के फ़ोन पर चलती है।</Body>
          <Body soft>“Where am I?” works on the parent’s Android phone, where it can find the location and speak the way home.</Body>
        </Card>
        <Button mode="parent" variant="quiet" label="वापस" hint="Back" onPress={leave} />
      </Screen>
    );
  }

  const way = found?.home ? directionsUrl(found.home) : found?.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(found.address)}` : null;

  return (
    <Screen style={{ gap: P.gap }} footer={<HelpButton onStart={() => Speech.stop()} />}>
      <Title mode="parent">मैं कहाँ हूँ?</Title>
      <Card tone="peacock" style={{ gap: space.sm }}>
        {found ? (
          found.lines.map((line) => (
            <Text key={line} style={styles.line}>
              {line}
            </Text>
          ))
        ) : (
          <Text style={styles.line} accessibilityLiveRegion="polite">
            देख रही हूँ…
          </Text>
        )}
      </Card>
      <View style={{ flex: 1 }} />
      {way ? (
        <Button mode="parent" variant="secondary" label="घर का रास्ता" hint="Opens walking directions home in Google Maps" onPress={() => Linking.openURL(way).catch(() => {})} />
      ) : null}
      {found?.contact ? (
        <Button
          mode="parent"
          variant="answer"
          label={`${found.contact.name} को फ़ोन करें`}
          hint={`Calls ${found.contact.name}`}
          onPress={() => {
            Speech.stop();
            callNow(found.contact!.phone);
          }}
        />
      ) : null}
      <Button mode="parent" variant="quiet" label="मैं ठीक हूँ" hint="Closes this screen" onPress={leave} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: { fontFamily: fonts.semibold, fontSize: P.lead, lineHeight: P.lead * P.lineHeight, color: palette.ink },
});
