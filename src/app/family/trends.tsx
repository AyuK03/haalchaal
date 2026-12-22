import { router, useFocusEffect } from 'expo-router';
import { Printer, Share2 } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { ChartCard, DayBars, DoseBar, BucketBars, LaneStrip, RecallChart } from '@/family/charts';
import { loadTrends, type TrendState } from '@/family/load';
import { buildReport, reportHtml, reportText } from '@/insights/report';
import { coverageNote, medicinesTakeaway, minutesTakeaway, moodTakeaway, namingTakeaway, outingsTakeaway, RECALL_CAPTION, recallTakeaway, sleepTakeaway } from '@/insights/takeaways';
import { buildInsights, shortDate, type Day, type Mood, type Period, type Sleep } from '@/insights/trends';
import { shareOrPrint } from '@/family/share';
import { BackLink, Body, Button, Card, Chips, Screen, Title } from '@/ui/components';
import { density, fonts, palette, radius, space } from '@/ui/tokens';

const F = density.family;

const PERIODS: { value: Period; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: '3 months' },
];

// Good / okay / low by position first; colour repeats it. Low is peacock, never red.
const MOOD_LANES = [
  { key: 'good' as const, label: 'Good', color: palette.leaf },
  { key: 'okay' as const, label: 'Okay', color: palette.marigold },
  { key: 'low' as const, label: 'Low', color: palette.peacock },
  { key: 'none' as const, label: 'No call', color: palette.control, hollow: true },
];
const SLEEP_LANES = [
  { key: 'good' as const, label: 'Good', color: palette.leaf },
  { key: 'okay' as const, label: 'Okay', color: palette.marigold },
  { key: 'poor' as const, label: 'Poor', color: palette.peacock },
];
const moodOf = (d: Day): Mood | 'none' | null => d.mood ?? (d.calls && !d.answered ? 'none' : null);
const sleepOf = (d: Day): Sleep | null => d.sleep;

function useTrends(): TrendState {
  const [state, setState] = useState<TrendState>({ kind: 'loading' });
  useFocusEffect(
    useCallback(() => {
      loadTrends()
        .then(setState)
        .catch(() => setState({ kind: 'error' }));
    }, []),
  );
  return state;
}

export default function Trends() {
  const state = useTrends();
  const [period, setPeriod] = useState<Period>('month');
  const [now] = useState(() => new Date());
  const ready = state.kind === 'ready' ? state : null;
  const x = useMemo(() => (ready ? buildInsights(ready.input, period, now) : null), [ready, period, now]);

  const back = <BackLink label="Today" fallback="/family" />;
  if (!ready || !x) {
    return (
      <Screen>
        {back}
        <Title>Trends</Title>
        {state.kind === 'setup' ? (
          <Card style={{ gap: space.sm }}>
            <Body>Add your parent and link their phone; trends build up from the daily calls.</Body>
            <Button label="Add your parent" onPress={() => router.push('/family/pair')} />
          </Card>
        ) : state.kind === 'error' ? (
          <Card>
            <Body>Could not load the trends. Check the connection and open this screen again.</Body>
          </Card>
        ) : null}
      </Screen>
    );
  }

  const who = ready.addressAs || 'Your parent';
  const noCalls = !x.days.some((d) => d.calls);
  const range = `${shortDate(x.from)} – ${shortDate(x.to)}`;
  const coverage = coverageNote(x);
  const meds = x.days.reduce((a, d) => ({ taken: a.taken + d.meds.taken, missed: a.missed + d.meds.missed, unconfirmed: a.unconfirmed + d.meds.unconfirmed }), { taken: 0, missed: 0, unconfirmed: 0 });
  const empty = noCalls ? `No calls in ${range}. Each daily call adds a day here.` : null;
  const report = () => {
    const r = buildReport(x, ready.name && ready.name !== who ? `${ready.name} (${who})` : who);
    shareOrPrint(r.title, reportText(r), reportHtml(r)).catch(() => {});
  };

  return (
    <Screen style={styles.page}>
      {back}
      <View>
        <Text style={styles.who}>{`${who} · ${range}`}</Text>
        <Title>Trends</Title>
      </View>

      {ready.sample ? (
        <Card tone="peacock" style={{ gap: space.xs }}>
          <Body>Sample family: three months of calls with a parent living alone. Sign in and link your parent&apos;s phone to see their own.</Body>
        </Card>
      ) : null}

      <Chips options={PERIODS} value={[period]} onChange={setPeriod} />
      {coverage ? <Body soft>{coverage}</Body> : null}

      <View style={styles.tiles}>
        {x.tiles.map((t) => (
          <View key={t.key} style={styles.tile} accessible accessibilityLabel={`${t.label}: ${t.value}${t.change ? `, ${t.change}` : ''}`}>
            <Text style={styles.tileLabel}>{t.label}</Text>
            <Text style={styles.tileValue}>{t.value}</Text>
            <Text style={styles.tileChange}>{t.change ?? 'Nothing earlier to compare'}</Text>
          </View>
        ))}
      </View>

      <View style={styles.charts}>
        <ChartCard
          title="Mood by day"
          takeaway={moodTakeaway(x.days)}
          label={`Good ${x.cur.moods.good} days, okay ${x.cur.moods.okay}, low ${x.cur.moods.low}, ${x.days.filter((d) => moodOf(d) === 'none').length} days the call was missed.`}
          empty={empty}
        >
          {(w) => <LaneStrip width={w} days={x.days} lanes={MOOD_LANES} valueOf={moodOf} />}
        </ChartCard>

        <ChartCard title="Sleep" takeaway={sleepTakeaway(x.days)} label={`Good ${x.cur.sleeps.good} nights, okay ${x.cur.sleeps.okay}, poor ${x.cur.sleeps.poor}.`} empty={empty}>
          {(w) => <LaneStrip width={w} days={x.days} lanes={SLEEP_LANES} valueOf={sleepOf} />}
        </ChartCard>

        <ChartCard title="Minutes talked with Saathi" takeaway={minutesTakeaway(x)} label={`${x.cur.minutes} minutes over ${x.cur.answered} answered calls.`} empty={empty}>
          {(w) => <DayBars width={w} days={x.days} color={palette.peacock} />}
        </ChartCard>

        <ChartCard
          title={period === 'week' ? 'Outings and people, by day' : 'Outings and people, by week'}
          takeaway={outingsTakeaway(x)}
          label={x.buckets.map((b) => `${b.label}: out ${b.daysOut}, met ${b.people}`).join('; ')}
          empty={empty}
        >
          {(w) => (
            <BucketBars
              width={w}
              buckets={x.buckets}
              rows={[
                { label: period === 'week' ? 'Went out' : 'Days out', color: palette.leaf, value: (b) => b.daysOut },
                { label: 'People', color: palette.marigold, value: (b) => b.people },
              ]}
            />
          )}
        </ChartCard>

        <ChartCard
          title="Medicines"
          takeaway={medicinesTakeaway(x.days)}
          label={`Taken ${meds.taken}, missed ${meds.missed}, not confirmed ${meds.unconfirmed}.`}
          empty={x.cur.medTotal ? null : 'Medicine reminders appear here once medicines are added in the care profile.'}
        >
          {(w) => <DoseBar width={w} {...meds} />}
        </ChartCard>

        <ChartCard
          title="Memory game: words recalled of 3"
          takeaway={recallTakeaway(x)}
          label={`${x.games.length} games. Scores from 0 to 3 words, with the average of the last 7 games.`}
          empty={x.games.length ? null : 'Saathi plays a short 3-word game in some calls; scores appear here once it has been played.'}
          caption={RECALL_CAPTION}
        >
          {(w) => <RecallChart width={w} days={x.days} games={x.games} />}
        </ChartCard>

        <ChartCard
          title="Naming game: things named"
          takeaway={namingTakeaway(x)}
          label={`${x.naming.length} games. How many fruits, vegetables or animals they named, with the average of the last 7 games.`}
          empty={x.naming.length ? null : 'On other days Saathi asks them to name fruits, vegetables or animals; counts appear here once it has been played.'}
          caption={RECALL_CAPTION}
        >
          {(w) => <RecallChart width={w} days={x.days} games={x.naming} max={Math.max(10, Math.ceil(Math.max(...x.naming.map((g) => g.score)) / 5) * 5)} unit="thing" />}
        </ChartCard>
      </View>

      <Card tone="sand" style={{ gap: space.sm }}>
        <Body>{`A one-page summary of this ${period === 'quarter' ? '3 months' : period} to take to the doctor. For discussing with the doctor; not a diagnosis.`}</Body>
        <Button
          label={Platform.OS === 'web' ? 'Print a report' : 'Share a report'}
          variant="secondary"
          icon={Platform.OS === 'web' ? <Printer color={palette.white} size={20} /> : <Share2 color={palette.white} size={20} />}
          hint="Calls, mood, sleep, outings, medicines, memory game and alerts for the chosen period"
          onPress={report}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { maxWidth: 1080 },
  who: { fontFamily: fonts.medium, fontSize: F.body, color: palette.inkSoft },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: {
    flexBasis: 150,
    flexGrow: 1,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.sandDeep,
    borderRadius: radius.md,
    padding: space.md - 2,
    gap: 2,
  },
  tileLabel: { fontFamily: fonts.medium, fontSize: F.caption, color: palette.inkSoft },
  tileValue: { fontFamily: fonts.bold, fontSize: F.title, color: palette.ink },
  tileChange: { fontFamily: fonts.medium, fontSize: F.caption, color: palette.inkSoft },
  charts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
});
