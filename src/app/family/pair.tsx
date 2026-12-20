import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { addElder, familyEmail, myElder, newPairingCode, sendCode, verifyCode, type ElderRow } from '@/backend/pairing';
import { Body, Button, Card, Field, Label, Screen, Title } from '@/ui/components';
import { density, fonts, palette, space } from '@/ui/tokens';

type Step = 'loading' | 'email' | 'otp' | 'setup' | 'ready';

/** Family admin: sign in with an email code, add the parent, get a code for the parent's phone. */
export default function Pair() {
  const [step, setStep] = useState<Step>('loading');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [addressAs, setAddressAs] = useState('');
  const [elder, setElder] = useState<ElderRow | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const afterSignIn = async () => {
    const found = await myElder();
    setElder(found);
    setStep(found ? 'ready' : 'setup');
  };

  useEffect(() => {
    familyEmail()
      .then((signedIn) => (signedIn ? afterSignIn() : setStep('email')))
      .catch(() => setStep('email'));
  }, []);

  // Runs one step; shows its error in plain words instead of failing silently.
  const run = (fn: () => Promise<void>) => async () => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Title>Pair your parent&apos;s phone</Title>

      {step === 'loading' ? <Body soft>Checking your sign-in…</Body> : null}

      {step === 'email' ? (
        <>
          <Body soft>Sign in with your email. We send a 6-digit code: no password, nothing to click.</Body>
          <Field label="Your email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <Button label={busy ? 'Sending…' : 'Send code'} onPress={run(async () => (await sendCode(email), setStep('otp')))} />
        </>
      ) : null}

      {step === 'otp' ? (
        <>
          <Body soft>We sent a code to {email}. It works for 15 minutes.</Body>
          <Field label="6-digit code" value={otp} onChangeText={setOtp} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" />
          <Button label={busy ? 'Checking…' : 'Sign in'} onPress={run(async () => (await verifyCode(email, otp), await afterSignIn()))} />
          <Button label="Use a different email" variant="quiet" onPress={() => setStep('email')} />
        </>
      ) : null}

      {step === 'setup' ? (
        <>
          <Body soft>Who will Saathi call? You can add their routines and interests later.</Body>
          <Field label="Their name" placeholder="Kamla Devi" value={name} onChangeText={setName} />
          <Field label="What Saathi should call them" placeholder="Amma, Papa ji, Dadi" value={addressAs} onChangeText={setAddressAs} />
          <Button
            label={busy ? 'Saving…' : 'Save'}
            onPress={run(async () => {
              if (!name.trim() || !addressAs.trim()) throw new Error('Please fill in both boxes.');
              setElder(await addElder(name, addressAs));
              setStep('ready');
            })}
          />
        </>
      ) : null}

      {step === 'ready' && elder ? (
        <>
          <Body>
            Set up for <Text style={styles.bold}>{elder.name}</Text> ({elder.addressAs}).
          </Body>
          {code ? (
            <Card tone="peacock" style={{ gap: space.sm, alignItems: 'center' }}>
              <Label>Code for {elder.addressAs}&apos;s phone</Label>
              <Text style={styles.code} accessibilityLabel={`Code ${code.split('').join(' ')}`}>
                {code}
              </Text>
              <Body soft>On their phone: open HaalChaal, tap “Link this phone to a family”, and type this code. It works once, for 15 minutes.</Body>
            </Card>
          ) : null}
          <Button label={busy ? 'Making a code…' : code ? 'Make a new code' : 'Get a code for their phone'} onPress={run(async () => setCode(await newPairingCode(elder.id)))} />
        </>
      ) : null}

      {error ? (
        <Card tone="danger">
          <Body>{error}</Body>
        </Card>
      ) : null}

      <Button label="Back" variant="quiet" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bold: { fontFamily: fonts.bold },
  code: { fontFamily: fonts.bold, fontSize: density.family.display + 8, letterSpacing: 8, color: palette.ink },
});
