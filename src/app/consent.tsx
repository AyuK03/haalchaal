import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { pairedName } from '@/backend/pairing';
import { HelpButton } from '@/help/HelpButton';
import { CONSENT_POINTS, consentScript, needsConsent } from '@/trust/consent';
import { giveConsent, holdRings, readConsent, stopSaathi, wipeThisPhone } from '@/trust/phone';
import { Body, Button, Card, Screen, Title } from '@/ui/components';
import { playSound } from '@/ui/sounds';
import { density, fonts, palette, space } from '@/ui/tokens';
import { speakHindi } from '@/voice/hindi';

const P = density.parent;

type Mode = 'loading' | 'ask' | 'on' | 'off' | 'confirmStop' | 'confirmWipe';

const STOP_TEXT =
  'साथी बंद करने पर रोज़ का फ़ोन नहीं आएगा। दवा की याद पहले जैसी आती रहेगी, क्योंकि वो आपके परिवार ने आपकी सेहत के लिए लगाई है। परिवार को पता चलेगा कि आपने साथी बंद किया है। आप कभी भी फिर से शुरू कर सकते हैं।';
const OFF_TEXT = 'साथी बंद है। रोज़ का फ़ोन नहीं आएगा। दवा की याद पहले जैसी आती रहेगी। जब चाहें, "साथी शुरू करें" दबाइए।';
const WIPE_TEXT =
  'यह फ़ोन परिवार से अलग हो जाएगा। रोज़ का फ़ोन और दवा की याद, दोनों इस फ़ोन पर बंद हो जाएँगे। परिवार के पास जो हाल पहुँच चुका है, वो उनके पास रहेगा।';
const THANKS = 'धन्यवाद! अब मैं रोज़ आपको फ़ोन करूँगी।';
const OFFLINE = 'इंटरनेट नहीं मिल रहा। इंटरनेट चालू करके फिर से "हाँ, ठीक है" दबाइए।';

const say = (text: string) => {
  Speech.stop();
  speakHindi(text);
};

/**
 * The parent's consent, in their own voice and on their own phone: Saathi explains
 * herself aloud and the parent says yes or no. Later the same screen shows that
 * Saathi is on, and has the deliberate steps to turn her off or wipe this phone.
 */
export default function Consent() {
  const [mode, setMode] = useState<Mode>('loading');
  const [name, setName] = useState('');
  const [since, setSince] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const thanking = useRef(false);

  useEffect(() => {
    void (async () => {
      const [c, n] = await Promise.all([readConsent(), pairedName()]);
      setName(n ?? '');
      if (!needsConsent(c)) {
        setSince(c!.at);
        return setMode('on');
      }
      // No calls until the parent agrees (a phone paired before this screen existed may have times set).
      await holdRings();
      if (c?.state === 'declined' || c?.state === 'withdrawn') {
        setMode('off');
        return say(OFF_TEXT);
      }
      setMode('ask');
      say(consentScript(n ?? ''));
    })();
    return () => {
      if (!thanking.current) Speech.stop(); // the thank-you after "हाँ" finishes on the next screen
    };
  }, []);

  const go = (next: Mode, text: string) => {
    setProblem(null);
    setMode(next);
    say(text);
  };

  const yes = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const result = await giveConsent().catch(() => ({ ok: false as const }));
    setBusy(false);
    if (!result.ok) {
      setProblem(OFFLINE);
      return say(OFFLINE);
    }
    playSound('success', 0.7);
    thanking.current = true;
    say(THANKS);
    // First time on an Android phone: choose the call times and check the phone's settings.
    router.replace(!result.hasTimes && Platform.OS === 'android' ? '/daily-call' : '/parent');
  };

  const stop = async () => {
    if (busy) return;
    setBusy(true);
    await stopSaathi().catch(() => {});
    setBusy(false);
    go('off', OFF_TEXT);
  };

  const wipe = async () => {
    if (busy) return;
    setBusy(true);
    Speech.stop();
    await wipeThisPhone().catch(() => {});
    router.replace('/');
  };

  if (mode === 'loading') return <Screen>{null}</Screen>;

  const privacy = <Button mode="parent" variant="quiet" label="निजता की जानकारी" hint="Privacy: what is kept and who sees it" onPress={() => router.push('/privacy')} />;
  const wipeButton = <Button mode="parent" variant="quiet" label="इस फ़ोन से सब मिटाएँ" hint="Unlink this phone and erase what is on it" onPress={() => go('confirmWipe', WIPE_TEXT)} />;

  if (mode === 'ask') {
    return (
      <Screen style={{ gap: P.gap }}>
        <Title mode="parent">{name ? `नमस्ते ${name}` : 'नमस्ते'}</Title>
        <Card style={{ gap: space.md }}>
          {CONSENT_POINTS.map((p) => (
            <View key={p.en} style={styles.point}>
              <View style={styles.dot} />
              <Text style={[styles.pointHi, { flex: 1 }]} accessibilityHint={p.en}>
                {p.hi}
              </Text>
            </View>
          ))}
        </Card>
        {problem ? (
          <Card tone="sand">
            <Body mode="parent">{problem}</Body>
          </Card>
        ) : null}
        <Button mode="parent" variant="answer" label={busy ? 'रुकिए…' : 'हाँ, ठीक है'} hint="Yes, I agree" onPress={yes} />
        <Button mode="parent" variant="secondary" label="फिर से सुनाओ" hint="Hear it again" onPress={() => say(consentScript(name))} />
        <Button mode="parent" variant="quiet" label="नहीं" hint="No, Saathi will not call" onPress={stop} />
      </Screen>
    );
  }

  if (mode === 'confirmStop' || mode === 'confirmWipe') {
    const stopping = mode === 'confirmStop';
    return (
      <Screen style={{ gap: P.gap }}>
        <Title mode="parent">{stopping ? 'साथी बंद करें?' : 'इस फ़ोन से सब मिटाएँ?'}</Title>
        <Card tone="sand" style={{ gap: space.sm }}>
          <Body mode="parent">{stopping ? STOP_TEXT : WIPE_TEXT}</Body>
          <Body soft>
            {stopping
              ? 'Turn Saathi off: no daily calls. Medicine reminders keep ringing, because the family set them for your health. Your family will see that you turned Saathi off.'
              : 'This phone is unlinked from the family and wiped: no daily calls and no medicine reminders on it. What your family already has stays with them.'}
          </Body>
        </Card>
        <Button mode="parent" variant="dark" label={busy ? 'रुकिए…' : stopping ? 'हाँ, बंद करें' : 'हाँ, सब मिटाएँ'} onPress={stopping ? stop : wipe} />
        <Button
          mode="parent"
          variant="answer"
          label={stopping ? 'नहीं, चालू रखें' : 'नहीं, रहने दें'}
          onPress={() => (since ? go('on', 'ठीक है, साथी चालू है।') : go('off', OFF_TEXT))}
        />
      </Screen>
    );
  }

  if (mode === 'off') {
    return (
      <Screen style={{ gap: P.gap }}>
        <Title mode="parent">साथी बंद है</Title>
        <Card tone="sand" style={{ gap: space.sm }}>
          <Body mode="parent">रोज़ का फ़ोन नहीं आएगा। दवा की याद पहले जैसी आती रहेगी, क्योंकि वो आपके परिवार ने लगाई है।</Body>
          <Body soft>Saathi is off: no daily calls. Medicine reminders set by your family keep ringing.</Body>
        </Card>
        <Button mode="parent" label="साथी शुरू करें" hint="Hear what Saathi does and agree" onPress={() => go('ask', consentScript(name))} />
        {privacy}
        {wipeButton}
        <View style={{ flex: 1 }} />
        <HelpButton onStart={() => Speech.stop()} />
      </Screen>
    );
  }

  const sinceText = since ? new Date(since).toLocaleDateString('hi-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  return (
    <Screen style={{ gap: P.gap }}>
      <Title mode="parent">साथी चालू है</Title>
      <Body mode="parent" soft>
        {sinceText ? `आपने ${sinceText} को हाँ कहा था।` : ''}
      </Body>
      <Button mode="parent" variant="secondary" label="फिर से सुनाओ" hint="Hear what Saathi does" onPress={() => say(consentScript(name))} />
      <Button mode="parent" variant="dark" label="साथी बंद करें" hint="Turn Saathi off" onPress={() => go('confirmStop', STOP_TEXT)} />
      {privacy}
      {Platform.OS === 'android' ? (
        <Button mode="parent" variant="quiet" label="फ़ोन की तैयारी" hint="For the family: call times and the phone's settings" onPress={() => router.push('/daily-call')} />
      ) : null}
      {wipeButton}
      <Button mode="parent" variant="quiet" label="वापस" onPress={() => (router.canGoBack() ? router.back() : router.replace('/parent'))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: palette.terracotta, marginTop: (P.body * P.lineHeight - 12) / 2 },
  pointHi: { fontFamily: fonts.semibold, fontSize: P.body, lineHeight: P.body * P.lineHeight, color: palette.ink },
});
