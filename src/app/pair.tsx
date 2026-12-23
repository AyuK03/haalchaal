import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform } from 'react-native';

import { APK_URL } from '@/backend/config';
import { FamilyAccountError, redeemCode, resetThisPhone } from '@/backend/pairing';
import { refreshCare } from '@/medicine/sync';
import { reportDevice } from '@/push/device';
import { Body, Button, Card, Field, Screen, Title } from '@/ui/components';
import { playSound } from '@/ui/sounds';
import { density, space } from '@/ui/tokens';

type State = 'idle' | 'busy' | 'wrong' | 'offline' | 'family' | 'done';

const MESSAGE: Partial<Record<State, string>> = {
  wrong: 'यह कोड सही नहीं है या पुराना हो गया है। परिवार से नया कोड माँगें।',
  offline: 'इंटरनेट नहीं मिल रहा। थोड़ी देर बाद फिर कोशिश करें।',
  family: 'यह फ़ोन परिवार के सदस्य के खाते से जुड़ा है। यह कोड माता-पिता के फ़ोन पर डालें।',
};

/** Parent's phone: type the family's 6-digit code to link this phone. */
export default function PairPhone() {
  const [code, setCode] = useState('');
  const [state, setState] = useState<State>('idle');

  const link = async () => {
    setState('busy');
    try {
      const linked = await redeemCode(code);
      if (linked) {
        playSound('success', 0.7);
        // The family's profile now: medicine reminders arm straight away, not at the next launch.
        void refreshCare().then(() => reportDevice());
      }
      setState(linked ? 'done' : 'wrong');
    } catch (e) {
      setState(e instanceof FamilyAccountError ? 'family' : 'offline');
    }
  };

  if (state === 'done') {
    return (
      <Screen>
        <Title mode="parent">जुड़ गया!</Title>
        <Card tone="leaf">
          <Body mode="parent">यह फ़ोन अब आपके परिवार से जुड़ गया है।</Body>
        </Card>
        {/* Consent first; after a yes it leads on to the phone setup (Android) or home. */}
        <Body mode="parent" soft>पहले साथी अपने बारे में बताएगी, फिर आप हाँ या ना कहें।</Body>
        <Button mode="parent" label="आगे" hint="Saathi explains herself and asks for your consent" onPress={() => router.replace('/consent')} />
      </Screen>
    );
  }

  // In a browser Saathi can't ring every day: the parent's phone needs the app first.
  if (Platform.OS === 'web') {
    return (
      <Screen>
        <Title mode="parent">पहले ऐप डालें</Title>
        <Body mode="parent">साथी का रोज़ का फ़ोन ऐप से ही आता है। इसी फ़ोन पर ऐप डालें, खोलें, और वहाँ परिवार का कोड लिखें।</Body>
        <Body soft>Install the app on this Android phone, open it, choose the parent option there, and type the family&apos;s code.</Body>
        <Button mode="parent" variant="answer" label="ऐप डाउनलोड करें" hint="Downloads the HaalChaal Android app" onPress={() => Linking.openURL(APK_URL)} />
        <Button mode="parent" variant="quiet" label="वापस" onPress={async () => (await resetThisPhone(), router.replace('/'))} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title mode="parent">परिवार से जोड़ें</Title>
      <Body mode="parent" soft>
        परिवार के ऐप में दिखा 6 अंकों का कोड यहाँ लिखें।
      </Body>
      <Field
        mode="parent"
        label="कोड"
        value={code}
        onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
        keyboardType="number-pad"
        maxLength={6}
        style={{ fontSize: density.parent.display, letterSpacing: 8, textAlign: 'center' }}
      />
      {MESSAGE[state] ? (
        <Card tone="sand">
          <Body mode="parent">{MESSAGE[state]}</Body>
        </Card>
      ) : null}
      <Button
        mode="parent"
        label={state === 'busy' ? 'जोड़ रहे हैं…' : 'जोड़ें'}
        onPress={() => code.length === 6 && state !== 'busy' && link()}
        style={{ marginTop: space.sm }}
      />
      <Button
        mode="parent"
        variant="quiet"
        label="वापस"
        onPress={async () => {
          if (router.canGoBack()) return router.back();
          await resetThisPhone(); // opened at first launch: back means choosing again
          router.replace('/');
        }}
      />
    </Screen>
  );
}
