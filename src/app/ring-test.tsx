import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Share, StyleSheet, Text, View } from 'react-native';

import { readRingLog, Ring, type RingLogEntry, type RingStatus } from '../../modules/haalchaal-ring';
import { PhoneChecklist } from '@/ring/PhoneChecklist';
import { ringReport, TARGET_DAYS, TARGET_RATE } from '@/ring/report';
import { Body, Button, Card, Label, Screen, Title } from '@/ui/components';
import { label as timeLabel } from '@/ui/time';
import { TimePicker } from '@/ui/TimePicker';
import { fonts, palette, radius, space } from '@/ui/tokens';
import { useHush } from '@/ui/music';

const DEFAULT_TIMES = ['10:30', '19:00'];

const fmt = (ms: number) =>
  new Date(ms).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

type Snapshot = { status: RingStatus; times: string[]; since: number; log: RingLogEntry[]; now: number };

function readSnapshot(): Snapshot | null {
  if (!Ring) return null;
  return { status: Ring.getStatus(), times: Ring.getDailyTimes(), since: Ring.getSince(), log: readRingLog(), now: Date.now() };
}

export default function RingTest() {
  useHush(); // a ring must be heard alone
  const ring = Ring;
  const [snap, setSnap] = useState(readSnapshot);
  const [times, setTimes] = useState<string[]>(() => (snap?.times.length ? snap.times : DEFAULT_TIMES));
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(() => setSnap(readSnapshot()), []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    const timer = setInterval(refresh, 30_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [refresh]);

  if (!ring || !snap) {
    return (
      <Screen>
        <Title>Daily ring test</Title>
        <Card tone="sand">
          <Body>The ring test runs in the Android app. Install the APK from the project&apos;s GitHub Releases page on an Android phone.</Body>
        </Card>
        <Button label="Back" variant="quiet" onPress={() => router.back()} />
      </Screen>
    );
  }

  const { status, since, log, now } = snap;

  const start = () => {
    const next = ring.setDailyTimes([...new Set(times)]);
    setMessage(`Started. Next rings: ${Object.values(next).sort().map(fmt).join(' and ')}.`);
    refresh();
  };

  const tryRing = () => {
    const at = ring.scheduleTest(60);
    setMessage(`A test ring is set for ${fmt(at)}. Lock the phone and wait.`);
  };

  const savedTimes = snap.times.length ? snap.times : times;
  const report = ringReport(savedTimes, since, now, log);
  const ready = status && status.notificationsOn && status.exactAlarms && status.fullScreen && status.batteryUnrestricted;

  const share = () => {
    const lines = [
      `HaalChaal ring test · ${status?.manufacturer} ${status?.model} · Android SDK ${status?.sdk}`,
      `Times: ${savedTimes.map(timeLabel).join(', ')} · since ${since ? fmt(since) : 'not started'}`,
      `On time: ${report.onTime}/${report.expected} (${Math.round(report.onTimeRate * 100)}%) over ${report.days} day(s) · ${report.passed ? 'PASSED' : 'in progress'}`,
      `Settings: notifications ${status?.notificationsOn}, exact ${status?.exactAlarms}, full-screen ${status?.fullScreen}, battery unrestricted ${status?.batteryUnrestricted}`,
      '',
      ...report.rows.map((r) => `${r.slot}  ${r.status}${r.delayMinutes !== null ? ` (${r.delayMinutes} min)` : ''}${r.outcome ? ` · ${r.outcome}` : ''}`),
      '',
      'Raw log:',
      JSON.stringify(log),
    ];
    Share.share({ message: lines.join('\n') });
  };

  return (
    <Screen>
      <Title>Daily ring test</Title>
      <Body soft>
        Before any voice work, this proves the daily call rings on time on this phone: at least {Math.round(TARGET_RATE * 100)}% of rings within 2
        minutes, over {TARGET_DAYS} days.
      </Body>

      <Label>1 · Phone settings</Label>
      {status ? <PhoneChecklist status={status} onChange={() => {}} /> : null}

      <Label>2 · Call times</Label>
      {times.map((t, i) => (
        <TimePicker key={i} title={`Call ${i + 1}`} value={t} onChange={(v) => setTimes(times.map((x, j) => (j === i ? v : x)))} />
      ))}
      <Button label={since ? 'Restart the 5-day test' : 'Start the 5-day test'} onPress={start} />
      <Button label="Try a ring in 1 minute" variant="secondary" onPress={tryRing} hint="Then lock the phone" />
      {message ? (
        <Card tone="peacock">
          <Body>{message}</Body>
        </Card>
      ) : null}
      {!ready && status ? <Body soft>Finish the phone settings above first, or the result won&apos;t reflect real use.</Body> : null}

      <Label>3 · Result</Label>
      <Card tone={report.passed ? 'leaf' : 'surface'} style={{ gap: space.xs }}>
        <Text style={styles.big}>
          {report.expected ? `${report.onTime} of ${report.expected} on time` : since ? 'Waiting for the first ring' : 'Not started'}
        </Text>
        <Body soft>
          {report.days} of {TARGET_DAYS} days ·{' '}
          {report.passed ? 'Passed: the daily ring is reliable on this phone.' : `Target: ${Math.round(TARGET_RATE * 100)}% on time`}
        </Body>
      </Card>
      {report.rows
        .slice()
        .reverse()
        .map((r) => (
          <View key={r.slot} style={styles.row} accessible accessibilityLabel={`${r.slot}: ${r.status}`}>
            <Text style={styles.rowSlot}>{fmt(new Date(r.slot).getTime())}</Text>
            <Text style={[styles.badge, r.status === 'on_time' ? styles.ok : r.status === 'late' ? styles.late : styles.missed]}>
              {r.status === 'on_time' ? 'On time' : r.status === 'late' ? `Late ${r.delayMinutes} min` : 'Missed'}
            </Text>
          </View>
        ))}
      <Button label="Share results" variant="quiet" onPress={share} hint="Send the log to the developer" />
      <Button label="Back" variant="quiet" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardTitle: { fontFamily: fonts.bold, fontSize: 18, color: palette.ink },
  big: { fontFamily: fonts.extrabold, fontSize: 24, color: palette.ink },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: palette.sandDeep,
  },
  rowSlot: { fontFamily: fonts.medium, fontSize: 16, color: palette.ink },
  badge: { fontFamily: fonts.bold, fontSize: 14, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden' },
  ok: { backgroundColor: palette.leafSoft, color: palette.leaf },
  late: { backgroundColor: palette.terracottaSoft, color: palette.ink },
  missed: { backgroundColor: palette.dangerSoft, color: palette.danger },
});
