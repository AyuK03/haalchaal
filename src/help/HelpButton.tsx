import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Phone, PhoneCall } from 'lucide-react-native';
import { Linking, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Ring } from '../../modules/haalchaal-ring';
import { Button } from '@/ui/components';
import { density, fonts, palette, space } from '@/ui/tokens';
import { useHush } from '@/ui/music';
import { speakHindi } from '@/voice/hindi';
import type { Place } from './plan';
import { callNow, sendHelp, type HelpOutcome } from './send';

const P = density.parent;
const HELP_SECONDS = 5;
const LOCATION_TIMEOUT_MS = 8_000;

/**
 * "मदद चाहिए": one tap, a spoken 5-second countdown with a big Cancel, then the
 * family is told by app, push and email, the first contact is called, and one
 * tap sends the SMS from the phone's own SMS app.
 */
export function HelpButton({ onStart }: { onStart?: () => void }) {
  const [phase, setPhase] = useState<'idle' | 'counting' | 'sending' | 'done'>('idle');
  const [left, setLeft] = useState(HELP_SECONDS);
  const [outcome, setOutcome] = useState<HelpOutcome | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const place = useRef<Promise<Place | null>>(Promise.resolve(null));
  useHush(phase !== 'idle'); // no music while help is being sent

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  const stopTimer = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  const send = async () => {
    setPhase('sending');
    Speech.stop();
    const result = await sendHelp(place.current);
    setOutcome(result);
    setPhase('done');
    // During a call the phone's own audio takes over; otherwise say what was done.
    if (!result.dialed) speakHindi(result.lines.join(' '));
  };

  const start = () => {
    if (timer.current) return;
    onStart?.();
    // Ask where the phone is now, so the location is ready when the countdown ends.
    place.current = Ring?.getLocation(LOCATION_TIMEOUT_MS).catch(() => null) ?? Promise.resolve(null);
    speakHindi(`${HELP_SECONDS} सेकंड में परिवार को ख़बर जाएगी। रोकना हो तो रद्द करें दबाएँ।`);
    // Counted from the clock, not by ticks: timers run late when the phone is busy.
    const end = Date.now() + HELP_SECONDS * 1000;
    setLeft(HELP_SECONDS);
    setPhase('counting');
    timer.current = setInterval(() => {
      const n = Math.ceil((end - Date.now()) / 1000);
      if (n > 0) {
        setLeft(n);
        return;
      }
      stopTimer();
      void send();
    }, 200);
  };

  const cancel = () => {
    stopTimer();
    Speech.stop();
    setPhase('idle');
  };

  const close = () => {
    Speech.stop();
    setPhase('idle');
    setOutcome(null);
  };

  return (
    <>
      <Button
        mode="parent"
        variant="help"
        label="मदद चाहिए"
        icon={<PhoneCall color={palette.danger} size={26} />}
        hint="Help: after a 5 second countdown you can cancel, tells your family and calls them"
        onPress={start}
      />

      <Modal visible={phase === 'counting' || phase === 'sending'} animationType="fade" onRequestClose={cancel}>
        <SafeAreaView style={styles.panel}>
          <View style={styles.panelInner}>
            <View style={styles.panelBody}>
              <Text accessibilityRole="header" style={styles.panelTitle}>
                मदद
              </Text>
              {phase === 'counting' ? (
                <>
                  <Text style={styles.count} accessibilityElementsHidden importantForAccessibility="no">
                    {left}
                  </Text>
                  <Text style={styles.panelText}>{left} सेकंड में परिवार को ख़बर जाएगी</Text>
                </>
              ) : (
                <Text style={styles.panelText}>ख़बर भेज रहे हैं…</Text>
              )}
            </View>
            {phase === 'counting' ? (
              <Button mode="parent" variant="quiet" label="मत भेजिए" hint="Cancel: stops the help message" onPress={cancel} style={styles.cancel} />
            ) : null}
          </View>
        </SafeAreaView>
      </Modal>

      <Modal visible={phase === 'done'} animationType="fade" onRequestClose={close}>
        <SafeAreaView style={styles.done}>
          <ScrollView contentContainerStyle={styles.doneInner}>
            <Text accessibilityRole="header" style={styles.doneTitle}>
              परिवार को बता दिया है
            </Text>
            {outcome?.lines.map((line) => (
              <Text key={line} style={styles.doneLine}>
                {line}
              </Text>
            ))}
            <View style={{ gap: space.md, marginTop: space.md }}>
              {outcome?.composer ? (
                <Button
                  mode="parent"
                  variant="primary"
                  label="मैसेज भी भेजिए"
                  icon={<MessageSquare color={palette.white} size={26} />}
                  hint="Opens the SMS app with the help message to everyone; then tap Send"
                  onPress={() => Linking.openURL(outcome.composer!).catch(() => {})}
                />
              ) : null}
              {outcome?.others.map((c) => (
                <Button key={c.phone} mode="parent" variant="answer" label={`${c.name} को फ़ोन करें`} icon={<Phone color={palette.white} size={26} />} hint={`Calls ${c.name}${c.relation ? `, ${c.relation}` : ''}`} onPress={() => callNow(c.phone)} />
              ))}
              <Button mode="parent" variant="help" label="112 पर फ़ोन करें" icon={<Phone color={palette.danger} size={26} />} hint="Calls the emergency number 112: police, ambulance" onPress={() => callNow('112')} />
              <Button mode="parent" variant="quiet" label="ठीक है" hint="Closes this screen" onPress={close} />
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, backgroundColor: palette.danger },
  panelInner: { flex: 1, padding: space.lg, gap: space.lg },
  panelBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
  panelTitle: { fontFamily: fonts.extrabold, fontSize: P.title, lineHeight: P.title * 1.25, color: palette.white },
  count: { fontFamily: fonts.extrabold, fontSize: 132, lineHeight: 156, color: palette.white },
  panelText: { fontFamily: fonts.bold, fontSize: P.title, lineHeight: P.title * 1.3, color: palette.white, textAlign: 'center' },
  cancel: { minHeight: 104, backgroundColor: palette.white, borderColor: palette.white },
  done: { flex: 1, backgroundColor: palette.paper },
  doneInner: { padding: space.lg, gap: space.md, flexGrow: 1 },
  doneTitle: { fontFamily: fonts.extrabold, fontSize: P.title, lineHeight: P.title * 1.25, color: palette.ink, marginTop: space.lg },
  doneLine: { fontFamily: fonts.semibold, fontSize: P.body, lineHeight: P.body * P.lineHeight, color: palette.ink },
});
