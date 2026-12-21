import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { familyEmail } from '@/backend/pairing';
import { Body, Button, Card } from '@/ui/components';
import { density, fonts, palette, space } from '@/ui/tokens';
import type { AlertsState } from './browser';
import { alertsState, turnOnAlerts } from './family';

const F = density.family;
const LATER_KEY = 'haalchaal.alertsLater';
const LATER_MS = 7 * 86_400_000;

/**
 * On the family's Today screen, once signed in: turn on alerts for this phone or
 * browser with one tap (the permission is asked only then). On an iPhone, first the
 * steps to add HaalChaal to the Home Screen, since iOS sends web alerts only there.
 */
export function TurnOnAlertsCard({ addressAs }: { addressAs: string }) {
  const [state, setState] = useState<AlertsState | null>(null);
  const [justOn, setJustOn] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      if (!(await familyEmail())) return;
      const later = Number(await AsyncStorage.getItem(LATER_KEY));
      if (later && Date.now() - later < LATER_MS) return;
      const s = await alertsState();
      if (live) setState(s);
    })();
    return () => {
      live = false;
    };
  }, []);

  const notNow = () => {
    void AsyncStorage.setItem(LATER_KEY, String(Date.now()));
    setState(null);
  };

  if (justOn) {
    return (
      <Card tone="leaf">
        <Body>Alerts are on for this device. You will hear from us straight away if something needs you.</Body>
      </Card>
    );
  }

  if (state === 'off') {
    return (
      <Card tone="peacock" style={{ gap: space.sm }}>
        <Text style={styles.title}>Get alerts on this device</Text>
        <Body>{`Know straight away if ${addressAs} presses Help, misses calls or says something worrying, without opening the app.`}</Body>
        <Button
          label="Turn on alerts"
          variant="secondary"
          onPress={async () => {
            const next = await turnOnAlerts();
            setJustOn(next === 'on');
            setState(next);
          }}
        />
        <Button label="Not now" variant="quiet" onPress={notNow} />
      </Card>
    );
  }

  if (state === 'install-first') {
    return (
      <Card tone="peacock" style={{ gap: space.sm }}>
        <Text style={styles.title}>Install on iPhone for alerts</Text>
        <Body>iPhones send alerts only to web apps on the Home Screen. It takes three taps:</Body>
        <View style={{ gap: space.xs }}>
          <Body>1. In Safari, tap Share (the square with an arrow).</Body>
          <Body>2. Choose “Add to Home Screen”, then Add.</Body>
          <Body>3. Open HaalChaal from the Home Screen and tap “Turn on alerts”.</Body>
        </View>
        <Body>Needs iOS 16.4 or later. HaalChaal then also opens like an app.</Body>
        <Button label="Not now" variant="quiet" onPress={notNow} />
      </Card>
    );
  }

  if (state === 'blocked') {
    return (
      <Card tone="sand" style={{ gap: space.sm }}>
        <Body>Alerts are blocked for this site. To get them, allow notifications for HaalChaal in the browser’s site settings.</Body>
        <Button label="Not now" variant="quiet" onPress={notNow} />
      </Card>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.bold, fontSize: F.lead, color: palette.ink },
});
