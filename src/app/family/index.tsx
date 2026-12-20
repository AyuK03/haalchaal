import { router } from 'expo-router';
import { MessageCircle, PhoneCall } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { demoDay } from '@/family/demo';
import { Body, Button, Card, Label, Screen, Title } from '@/ui/components';
import { density, fonts, palette, radius, space } from '@/ui/tokens';

const F = density.family;

const todayLabel = () => new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export default function Today() {
  const day = demoDay;
  const [date] = useState(todayLabel);

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.who}>
            {day.addressAs} · {day.city}
          </Text>
          <Title>Today</Title>
        </View>
        <Text style={styles.date}>{date}</Text>
      </View>

      <View style={styles.chip} accessible accessibilityLabel={`Call answered at ${day.call.answeredAt}, ${day.call.minutes} minutes`}>
        <PhoneCall color={palette.leaf} size={16} strokeWidth={2.5} />
        <Text style={styles.chipText}>
          Call answered · {day.call.answeredAt} · {day.call.minutes} min
        </Text>
      </View>

      <Card style={{ gap: space.sm }}>
        <Label style={{ color: palette.terracotta }}>{`How ${day.addressAs}'s day went`}</Label>
        <Text style={styles.story}>{day.story}</Text>
      </Card>

      <View style={styles.grid}>
        {day.signals.map((s) => (
          <View key={s.label} style={styles.tile} accessible accessibilityLabel={`${s.label}: ${s.value}`}>
            <Text style={styles.tileLabel}>{s.label}</Text>
            <Text style={styles.tileValue}>{s.value}</Text>
          </View>
        ))}
      </View>

      <Card tone="sand" style={{ gap: space.sm }}>
        <Label>Worth knowing</Label>
        {day.worthKnowing.map((item) => (
          <View key={item} style={styles.item}>
            <View style={styles.bullet} />
            <Body style={styles.itemText}>{item}</Body>
          </View>
        ))}
      </Card>

      <Button
        label={`${day.hooks.length} things to talk about tonight`}
        variant="secondary"
        icon={<MessageCircle color={palette.white} size={22} />}
        hint="Opens your call coach"
        onPress={() => router.push('/family/coach')}
      />
      <Button label="Pair a parent's phone" variant="quiet" onPress={() => router.push('/family/pair')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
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
  story: { fontFamily: fonts.regular, fontSize: F.lead, lineHeight: F.lead * F.lineHeight, color: palette.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: {
    flexBasis: '45%',
    flexGrow: 1,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.sandDeep,
    borderRadius: radius.md,
    padding: space.md - 2,
    gap: 2,
  },
  tileLabel: { fontFamily: fonts.medium, fontSize: F.caption, color: palette.inkSoft },
  tileValue: { fontFamily: fonts.bold, fontSize: F.lead, color: palette.ink },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  bullet: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.terracotta, marginTop: (F.body * F.lineHeight - 8) / 2 },
  itemText: { flex: 1 },
});
