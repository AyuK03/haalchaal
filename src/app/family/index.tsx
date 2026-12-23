import { router } from 'expo-router';
import { Bell, ClipboardList, Mic, PhoneCall, Settings, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { alertList, dayLabel, type AlertRow } from '@/family/fromRows';
import { markAlert, type CareNow } from '@/family/load';
import { TurnOnAlertsCard } from '@/push/AlertsCard';
import { UpdateBanner } from '@/update/UpdateBanner';
import { useFamily } from '@/family/useFamily';
import { Appear, Body, Button, Card, Label, Screen, Skeleton, Title } from '@/ui/components';
import { display } from '@/ui/time';
import { density, fonts, palette, radius, space } from '@/ui/tokens';

const F = density.family;

const todayLabel = () => new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const clockEn = (t: string) => `${display(t).clock} ${display(t).en}`;

/** A Help press: red, first thing on the screen. */
function HelpBanner({ help, addressAs }: { help: CareNow['help']; addressAs: string }) {
  if (!help) return null;
  return (
    <Card tone="danger" style={{ gap: space.sm }}>
      <Text style={styles.helpTitle} accessibilityRole="header">
        {`${addressAs} pressed Help · ${help.day === 'Today' ? '' : `${help.day} `}${help.at}`}
      </Text>
      <Body>Call them now.</Body>
      {help.mapLink ? <Button label="Open the location" variant="quiet" hint="Opens the map" onPress={() => Linking.openURL(help.mapLink!)} /> : null}
    </Card>
  );
}

/** Today's medicine reminders on the parent's phone: taken, missed, put off. */
function MedicineCard({ medicines, now }: { medicines: CareNow['medicines']; now: Date }) {
  if (!medicines) return null;
  const day = dayLabel(`${medicines.date}T12:00`, now);
  return (
    <Card style={{ gap: space.xs }}>
      <Label style={{ color: palette.terracotta }}>{`Medicines · ${day}`}</Label>
      <Text style={styles.medTotal}>{`${medicines.taken} of ${medicines.total} taken`}</Text>
      {medicines.missed.map((m) => (
        <Text key={m.time} style={styles.medMissed}>{`Missed · ${clockEn(m.time)}: ${m.medicines.join(', ')}`}</Text>
      ))}
      {medicines.waiting.map((m) => (
        <Body key={m.time} soft>{`Not taken yet · ${clockEn(m.time)}: ${m.medicines.join(', ')}`}</Body>
      ))}
    </Card>
  );
}

/**
 * The week's alerts: "Seen", and "Useful" / "Wrong" so false alarms teach the system.
 * Marks are shown at once; on the sample family they stay on this screen.
 */
function AlertsCard({ alerts, now, sample }: { alerts: AlertRow[]; now: Date; sample: boolean }) {
  const [marks, setMarks] = useState<Record<string, { seen: boolean; feedback: 'useful' | 'wrong' | null }>>({});
  const [failed, setFailed] = useState(false);
  const list = alertList(alerts, now);
  if (!list.items.length) return null;
  const items = list.items.map((i) => ({ ...i, ...marks[i.id] }));
  const unseen = items.filter((i) => !i.seen).length;
  const mark = (id: string, feedback?: 'useful' | 'wrong') => {
    const before = marks[id];
    const current = items.find((i) => i.id === id);
    setMarks((m) => ({ ...m, [id]: { seen: true, feedback: feedback ?? current?.feedback ?? null } }));
    setFailed(false);
    if (sample) return;
    markAlert(id, feedback).catch(() => {
      setMarks((m) => ({ ...m, [id]: before ?? { seen: current?.seen ?? false, feedback: current?.feedback ?? null } }));
      setFailed(true);
    });
  };
  return (
    <Card style={{ gap: space.sm }}>
      <View style={styles.alertHead}>
        <Bell color={palette.terracotta} size={18} />
        <Label style={{ color: palette.terracotta }}>{unseen ? `Alerts this week · ${unseen} new` : 'Alerts this week'}</Label>
      </View>
      {items.map((a) => (
        <View key={a.id} style={styles.alert}>
          <Text style={[styles.alertText, a.seen ? { color: palette.inkSoft } : a.urgent && { color: palette.danger }]}>{a.text}</Text>
          <Text style={styles.alertWhen}>{a.when}{a.feedback === 'wrong' ? ' · false alarm' : a.seen || a.feedback ? ' · seen' : ''}</Text>
          {a.seen || a.feedback ? null : (
            <View style={styles.alertActions}>
              <Button label="Got it" variant="quiet" hint="Marks this alert as seen" onPress={() => mark(a.id, 'useful')} />
              <Pressable accessibilityRole="button" accessibilityHint="Tells Saathi this alert was wrong, so it raises fewer like it" onPress={() => mark(a.id, 'wrong')} style={styles.falseAlarm}>
                <Text style={styles.falseAlarmText}>False alarm</Text>
              </Pressable>
            </View>
          )}
        </View>
      ))}
      {failed ? <Body soft>Could not save that. Check the connection and try again.</Body> : null}
    </Card>
  );
}

export default function Today() {
  const state = useFamily();
  const [date] = useState(todayLabel);
  const [now] = useState(() => new Date());

  const header = (who: string) => (
    <View style={styles.header}>
      <View style={styles.headerText}>
        {who ? <Text style={styles.who}>{who}</Text> : null}
        <Title>Today</Title>
        <Text style={styles.date}>{date}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Settings" accessibilityHint="Family circle, invites, consent, music, download or delete" onPress={() => router.push('/family/settings')} style={styles.gear}>
        <Settings color={palette.ink} size={24} />
      </Pressable>
    </View>
  );
  const pairButton = <Button label="Pair a parent's phone" variant="quiet" onPress={() => router.push('/family/pair')} />;
  const profileButton = (
    <Button
      label="Care profile"
      variant="quiet"
      icon={<ClipboardList color={palette.ink} size={20} />}
      hint="What Saathi knows, medicine times and who the Help button reaches"
      onPress={() => router.push('/family/profile')}
    />
  );

  if (state.kind === 'loading') {
    return (
      <Screen>
        {header('')}
        <Skeleton cards={3} />
      </Screen>
    );
  }
  if (state.kind === 'circle') {
    return (
      <Screen>
        {header(state.addressAs)}
        <HelpBanner help={state.help} addressAs={state.addressAs} />
        <Body soft>
          {state.role === 'neighbour'
            ? `You're ${state.addressAs}'s neighbour in the family circle. Help presses and urgent alerts show here.`
            : `You're ${state.addressAs}'s safety contact. Alerts meant only for you show here.`}
        </Body>
        <AlertsCard alerts={state.alerts} now={now} sample={false} />
      </Screen>
    );
  }
  if (state.kind === 'setup' || state.kind === 'empty') {
    return (
      <Screen>
        {header(state.kind === 'empty' ? state.addressAs : '')}
        {state.kind === 'empty' ? <HelpBanner help={state.help} addressAs={state.addressAs} /> : null}
        <Card style={{ gap: space.sm }}>
          <Body>
            {state.kind === 'setup'
              ? 'Add your parent and link their phone, and their day will appear here after each call with Saathi.'
              : `No call yet. Once ${state.addressAs} talks with Saathi, the day's summary appears here.`}
          </Body>
        </Card>
        {state.kind === 'empty' ? <MedicineCard medicines={state.medicines} now={now} /> : null}
        {state.kind === 'empty' ? <AlertsCard alerts={state.alerts} now={now} sample={false} /> : null}
        {state.kind === 'setup' ? <Button label="Add your parent" onPress={() => router.push('/family/pair')} /> : profileButton}
        {state.kind === 'setup' ? (
          <Button label="Join with an invite code" variant="quiet" icon={<Users color={palette.ink} size={20} />} hint="A family member already added your parent" onPress={() => router.push('/family/join')} />
        ) : null}
        {state.kind === 'empty' ? pairButton : null}
      </Screen>
    );
  }

  const day = state.day;
  const sample = state.kind === 'sample';
  const status = day.call.status ?? 'answered';
  const answered = status === 'answered';
  // "Worth knowing" leaves out what an alert above already says (e.g. "Asked you to call").
  const plain = (x: string) => x.toLowerCase().replace(/[.']/g, '').trim();
  const alertTexts = alertList(state.alerts, now).items.map((a) => plain(a.text));
  const worth = day.worthKnowing.filter((w) => !alertTexts.some((t) => plain(w).includes(t) || t.includes(plain(w))));

  return (
    <Screen>
      {header(sample ? `${day.addressAs} · ${day.city}` : day.addressAs)}
      {sample ? null : <HelpBanner help={state.help} addressAs={day.addressAs} />}
      <UpdateBanner />
      {sample ? null : <TurnOnAlertsCard addressAs={day.addressAs} />}

      {sample ? (
        <Card tone="peacock" style={{ gap: space.xs }}>
          <Body>This is a sample. Sign in to see your parent&apos;s day.</Body>
          <Button label="Sign in" variant="secondary" onPress={() => router.push('/family/pair')} />
        </Card>
      ) : null}

      <View
        style={[styles.chip, !answered && styles.chipMissed]}
        accessible
        accessibilityLabel={answered ? `Call answered at ${day.call.answeredAt}, ${day.call.minutes} minutes` : `Call ${status} at ${day.call.answeredAt}`}
      >
        <PhoneCall color={answered ? palette.leaf : palette.danger} size={16} strokeWidth={2.5} />
        <Text style={[styles.chipText, !answered && { color: palette.danger }]}>
          {day.call.day && day.call.day !== 'Today' ? `${day.call.day} · ` : ''}
          {answered ? `Call answered · ${day.call.answeredAt}${day.call.minutes ? ` · ${day.call.minutes} min` : ''}` : `Call ${status === 'declined' ? 'declined' : 'missed'} · ${day.call.answeredAt}`}
        </Text>
      </View>

      <Appear>
        <Text style={styles.story}>{day.story}</Text>
      </Appear>

      {sample ? null : <MedicineCard medicines={state.medicines} now={now} />}

      <AlertsCard alerts={state.alerts} now={now} sample={sample} />

      {worth.length ? (
        <Card tone="sand" style={{ gap: space.sm }}>
          <Label>Worth knowing</Label>
          {worth.map((item) => (
            <View key={item} style={styles.item}>
              <View style={styles.bullet} />
              <Body style={styles.itemText}>{item}</Body>
            </View>
          ))}
        </Card>
      ) : null}

      {sample ? null : (
        <Button
          label={`Send ${day.addressAs} a note`}
          variant="quiet"
          icon={<Mic color={palette.ink} size={20} />}
          hint="A voice or written note Saathi plays at the start of the next call"
          onPress={() => router.push('/family/notes')}
        />
      )}
      {sample ? null : profileButton}
      {pairButton}
    </Screen>
  );
}

const styles = StyleSheet.create({
  alertHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  alert: { gap: 2, paddingTop: space.xs, borderTopWidth: 1, borderTopColor: palette.sandDeep },
  alertText: { fontFamily: fonts.semibold, fontSize: F.body, color: palette.ink },
  alertWhen: { fontFamily: fonts.medium, fontSize: F.caption, color: palette.inkSoft },
  falseAlarm: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  falseAlarmText: { fontFamily: fonts.semibold, fontSize: 15, color: palette.inkSoft, textDecorationLine: 'underline' },
  gear: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: palette.sandDeep, backgroundColor: palette.surface },
  alertActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md },
  headerText: { flex: 1 },
  who: { fontFamily: fonts.medium, fontSize: F.body, color: palette.inkSoft },
  date: { fontFamily: fonts.medium, fontSize: F.body, color: palette.inkSoft, paddingBottom: space.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs + 2,
    backgroundColor: palette.leafSoft,
    borderRadius: radius.pill,
    paddingHorizontal: space.md - 4,
    paddingVertical: space.xs + 2,
  },
  chipText: { fontFamily: fonts.semibold, fontSize: F.caption, color: palette.leaf },
  chipMissed: { backgroundColor: palette.dangerSoft },
  story: { fontFamily: fonts.regular, fontSize: F.lead, lineHeight: F.lead * F.lineHeight, color: palette.ink },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  bullet: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.terracotta, marginTop: (F.body * F.lineHeight - 8) / 2 },
  itemText: { flex: 1 },
  helpTitle: { fontFamily: fonts.extrabold, fontSize: F.lead, color: palette.danger },
  medTotal: { fontFamily: fonts.bold, fontSize: F.lead, color: palette.ink },
  medMissed: { fontFamily: fonts.semibold, fontSize: F.body, lineHeight: F.body * F.lineHeight, color: palette.danger },
});
