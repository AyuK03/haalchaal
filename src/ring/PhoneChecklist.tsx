import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AppState, Linking, PermissionsAndroid, Platform, StyleSheet, Text, type Permission } from 'react-native';

import { Ring, type RingStatus } from '../../modules/haalchaal-ring';
import { Body, Button, Card, CheckRow } from '@/ui/components';
import { fonts, palette, space } from '@/ui/tokens';
import { hindiVoice, refreshHindiVoice, speakHindi, type VoiceInfo } from '@/voice/hindi';

// Everything the phone must allow before Saathi's daily call and medicine reminders
// ring reliably, and the Help button can reach the family. Shared by the daily call
// setup and the 5-day ring test.

const AGGRESSIVE_OEMS = /oneplus|oppo|realme|xiaomi|redmi|poco|vivo|iqoo|huawei|honor|samsung/i;
const MANUAL_KEY = 'haalchaal.manualStepsDone';
const SAMPLE = 'नमस्ते! मैं साथी हूँ। आज आपका दिन कैसा रहा? आप पार्क गए थे क्या?';

export type Readiness = { done: number; total: number };

const HELP_PERMISSIONS = {
  // Plain names: PermissionsAndroid.PERMISSIONS is undefined on web, where this file also loads.
  call: 'android.permission.CALL_PHONE' as Permission,
  location: 'android.permission.ACCESS_FINE_LOCATION' as Permission,
} as const;
type HelpPermission = keyof typeof HELP_PERMISSIONS;

const checkHelp = async () => {
  const entries = await Promise.all(
    (Object.keys(HELP_PERMISSIONS) as HelpPermission[]).map(async (k) => [k, await PermissionsAndroid.check(HELP_PERMISSIONS[k]).catch(() => false)] as const),
  );
  return Object.fromEntries(entries) as Record<HelpPermission, boolean>;
};

/** The setting checks, the Hindi voice and, on phones that kill apps, the steps done by hand. */
export function PhoneChecklist({ status, onChange }: { status: RingStatus; onChange: (r: Readiness) => void }) {
  const ring = Ring!;
  const [voice, setVoice] = useState<VoiceInfo | null | undefined>(undefined);
  const [manualDone, setManualDone] = useState(false);
  const [help, setHelp] = useState<Record<HelpPermission, boolean>>({ call: false, location: false });
  const needsManual = AGGRESSIVE_OEMS.test(status.manufacturer);

  useEffect(() => {
    hindiVoice().then(setVoice);
    checkHelp().then(setHelp);
    AsyncStorage.getItem(MANUAL_KEY).then((v) => setManualDone(v === '1'));
    // Coming back from the settings: look again, the user may have installed Hindi or allowed a permission.
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      refreshHindiVoice().then(setVoice);
      checkHelp().then(setHelp);
    });
    return () => sub.remove();
  }, []);

  const checks = [status.notificationsOn, status.exactAlarms, status.fullScreen, status.batteryUnrestricted, !!voice, help.call, help.location, status.widgetPlaced, ...(needsManual ? [manualDone] : [])];
  const done = checks.filter(Boolean).length;
  useEffect(() => onChange({ done, total: checks.length }), [done, checks.length, onChange]);

  const allowNotifications = async () => {
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      if (r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) ring.openNotificationSettings();
    } else {
      ring.openNotificationSettings();
    }
  };

  const allowHelp = async (k: HelpPermission) => {
    const r = await PermissionsAndroid.request(HELP_PERMISSIONS[k]);
    if (r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) ring.openAppSettings();
    setHelp(await checkHelp());
  };

  const voiceDetail =
    voice === undefined
      ? 'Checking the phone’s voices…'
      : voice
        ? `Saathi speaks with ${voice.name}${/local/i.test(voice.identifier) ? ', stored on the phone so it works offline' : ''}. Play the sample: it should sound like a native Hindi speaker.`
        : 'No Hindi voice on this phone, so Saathi could sound foreign or unclear. Install the Hindi (India) voice in the speech settings.';

  return (
    <>
      <CheckRow
        ok={status.notificationsOn}
        title="सूचनाएँ · Notifications"
        detail="The call arrives as a ringing notification."
        fixLabel="Allow notifications"
        onFix={allowNotifications}
      />
      <CheckRow
        ok={status.exactAlarms}
        title="अलार्म · Alarms and reminders"
        detail="Lets the call ring at the exact minute, even in deep sleep."
        fixLabel="Open alarm settings"
        onFix={() => ring.openExactAlarmSettings()}
      />
      <CheckRow
        ok={status.fullScreen}
        title="पूरी स्क्रीन पर कॉल · Full-screen calls"
        detail="Shows the call over the lock screen, like a phone call."
        fixLabel="Open full-screen settings"
        onFix={() => ring.openFullScreenSettings()}
      />
      <CheckRow
        ok={status.batteryUnrestricted}
        title="बैटरी · Battery: unrestricted"
        detail="Stops Android from putting HaalChaal to sleep. In the list, pick All apps → HaalChaal → Don’t optimise."
        fixLabel="Open battery settings"
        onFix={() => ring.requestBatteryUnrestricted()}
      />
      <CheckRow
        ok={!!voice}
        title="हिंदी आवाज़ · Hindi voice"
        detail={voiceDetail}
        fixLabel="Open speech settings"
        onFix={() => Linking.sendIntent('com.android.settings.TTS_SETTINGS').catch(() => Linking.openSettings())}
      />
      <Button label="▶ Play Hindi sample" variant="quiet" onPress={() => speakHindi(SAMPLE)} />
      <CheckRow
        ok={help.call}
        title="फ़ोन · Help: call the family"
        detail="Help calls the first emergency contact straight away, without another tap."
        fixLabel="Allow phone calls"
        onFix={() => allowHelp('call')}
      />
      <CheckRow
        ok={help.location}
        title="जगह · Help: share location"
        detail="Only when Help is pressed: a map link goes with the family alert and the SMS."
        fixLabel="Allow location"
        onFix={() => allowHelp('location')}
      />
      <CheckRow
        ok={status.widgetPlaced}
        title="होम स्क्रीन पर साथी · Saathi on the home screen"
        detail="A big card with today’s day, date and next call; one tap talks to Saathi. If nothing appears: press and hold the home screen → Widgets → HaalChaal."
        fixLabel="Add to the home screen"
        onFix={() => void ring.pinWidget()}
      />
      {needsManual ? (
        <Card tone={manualDone ? 'surface' : 'sand'} style={{ gap: space.xs }}>
          <Text style={styles.title}>
            {manualDone ? '✓ ' : ''}Extra steps for {status.manufacturer}
          </Text>
          <Body>1. Settings → Apps → HaalChaal → Battery: turn on “Allow background activity” and “Allow auto launch”.</Body>
          <Body>2. Open Recent apps, press and hold HaalChaal, and tap Lock.</Body>
          <Body soft>The app can&apos;t check these, so tick them off once done. Without them, swiping the app away can stop the call.</Body>
          <Button label="Open app settings" variant="quiet" onPress={() => ring.openAppSettings()} />
          <Button
            label={manualDone ? 'Done ✓ (tap to undo)' : 'I’ve done both steps'}
            variant={manualDone ? 'quiet' : 'secondary'}
            onPress={async () => {
              await AsyncStorage.setItem(MANUAL_KEY, manualDone ? '0' : '1');
              setManualDone(!manualDone);
            }}
          />
        </Card>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.bold, fontSize: 18, color: palette.ink },
});
