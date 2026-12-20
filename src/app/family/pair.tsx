import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Share, StyleSheet, Text } from 'react-native';

import { checkEmail, friendlyAuthError } from '@/backend/auth-text';
import { APK_URL } from '@/backend/config';
import { addElder, familyEmail, myElder, newPairingCode, resetThisPhone, sendCode, setRole, verifyCode, type ElderRow } from '@/backend/pairing';
import { Body, Button, Card, Field, Label, Screen, Title } from '@/ui/components';
import { QrCode } from '@/ui/QrCode';
import { playSound } from '@/ui/sounds';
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
  const [resendIn, setResendIn] = useState(0);
  const [sentAt, setSentAt] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // Supabase allows a new code once a minute; count down so the button never fails.
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const afterSignIn = async () => {
    await setRole('family');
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
    if (busy) return; // a second tap would send a second code and cancel the first
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(friendlyAuthError(e));
    } finally {
      setBusy(false);
    }
  };

  const send = run(async () => {
    const checked = checkEmail(email);
    if (!checked.ok) throw new Error(checked.message);
    setEmail(checked.email);
    await sendCode(checked.email);
    setOtp('');
    setResendIn(60);
    setSentAt(new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }));
    setStep('otp');
  });

  const signIn = run(async () => {
    if (otp.length < 6) throw new Error('Please type all the digits from the email.');
    await verifyCode(email, otp);
    await afterSignIn();
  });

  return (
    <Screen>
      <Title>Pair your parent&apos;s phone</Title>

      {step === 'loading' ? <Body soft>Checking your sign-in…</Body> : null}

      {step === 'email' ? (
        <>
          <Body soft>Sign in with your email. We send a 6-digit code: no password, nothing to click.</Body>
          <Field label="Your email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" onSubmitEditing={send} />
          <Button label={busy ? 'Sending…' : 'Send code'} onPress={send} />
        </>
      ) : null}

      {step === 'otp' ? (
        <>
          <Body soft>
            We sent a code to <Text style={styles.bold}>{email}</Text> at {sentAt}. Use the newest email: the code is in its subject. Not that address? Tap “Use a different email”. Nothing in a few minutes? Check
            Spam.
          </Body>
          <Field
            label="Code from the email"
            value={otp}
            onChangeText={(t) => setOtp(t.replace(/\D/g, ''))}
            keyboardType="number-pad"
            maxLength={10}
            autoComplete="one-time-code"
            onSubmitEditing={signIn}
          />
          <Button label={busy ? 'Checking…' : 'Sign in'} onPress={signIn} />
          <Button label={resendIn > 0 ? `Send a new code (${resendIn} s)` : 'Send a new code'} variant="quiet" onPress={() => resendIn <= 0 && send()} />
          <Button
            label="Use a different email"
            variant="quiet"
            onPress={() => {
              setOtp('');
              setError(null);
              setStep('email');
            }}
          />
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
          <Card style={{ gap: space.sm, alignItems: 'center' }}>
            <Label>1 · Install HaalChaal on {elder.addressAs}&apos;s phone</Label>
            <QrCode value={APK_URL} label="QR code to download the HaalChaal app" />
            <Body soft>Scan with their phone&apos;s camera, or send them the link. Android phones only. If the phone asks, allow installing from this source.</Body>
            <Text selectable style={styles.link}>
              {APK_URL}
            </Text>
          </Card>
          <Label>2 · Link their phone</Label>
          {code ? (
            <Card tone="peacock" style={{ gap: space.sm, alignItems: 'center' }}>
              <Label>Code for {elder.addressAs}&apos;s phone</Label>
              <Text style={styles.code} accessibilityLabel={`Code ${code.split('').join(' ')}`}>
                {code}
              </Text>
              <Body soft>On their phone: open HaalChaal, tap “Link this phone to a family”, and type this code. It works once, for 15 minutes.</Body>
            </Card>
          ) : null}
          <Button label={busy ? 'Making a code…' : code ? 'Make a new code' : 'Get a code for their phone'} onPress={run(async () => (setCode(await newPairingCode(elder.id)), playSound('success', 0.6)))} />
          <Button label="Send the link and steps to them" variant="secondary" onPress={run(async () => setNotice((await shareSetup(elder.addressAs, code)) === 'copied' ? 'Copied the link and steps. Paste them into WhatsApp or a message.' : null))} />
          <Button label="Open the family app" variant="quiet" onPress={() => router.replace('/family')} />
        </>
      ) : null}

      {notice ? (
        <Card tone="leaf">
          <Body>{notice}</Body>
        </Card>
      ) : null}

      {error ? (
        <Card tone="danger">
          <Body>{error}</Body>
        </Card>
      ) : null}

      <Button
        label={step === 'ready' ? 'Sign out' : 'Back'}
        variant="quiet"
        onPress={async () => {
          if (step !== 'ready' && router.canGoBack()) return router.back();
          await resetThisPhone();
          router.replace('/');
        }}
      />
    </Screen>
  );
}

/** The install link and steps in one message, for WhatsApp or SMS; copied on browsers that can't share. */
async function shareSetup(addressAs: string, code: string | null) {
  const message = [
    `Saathi (HaalChaal) for ${addressAs}'s phone:`,
    `1. Open this link on the phone and install the app: ${APK_URL}`,
    '2. Open HaalChaal and tap "मैं — साथी मुझे फ़ोन करेगी".',
    code ? `3. Type this code: ${code} (works once, for 15 minutes).` : '3. Type the 6-digit code I will send you.',
  ].join('\n');
  const nav = (globalThis as { navigator?: Navigator }).navigator;
  if (Platform.OS === 'web' && !nav?.share) {
    await nav?.clipboard.writeText(message);
    return 'copied';
  }
  await Share.share({ message });
  return 'shared';
}

const styles = StyleSheet.create({
  bold: { fontFamily: fonts.bold },
  link: { fontFamily: fonts.medium, fontSize: density.family.caption, color: palette.peacockDeep, textAlign: 'center' },
  code: { fontFamily: fonts.bold, fontSize: density.family.display + 8, letterSpacing: 8, color: palette.ink },
});
