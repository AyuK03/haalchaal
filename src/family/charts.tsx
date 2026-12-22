import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';

import { Body, Card, Label } from '@/ui/components';
import { density, fonts, palette, space } from '@/ui/tokens';
import { shortDate, weekday, type Bucket, type Day, type Game } from '@/insights/trends';

// Trend charts drawn with plain SVG. Rules: no line across a missing day, values
// placed by position (colour only repeats it, so colour-blind readers lose
// nothing), direct labels instead of legends, red never used (it means emergency).

const F = density.family;
const AXIS = 13;
const LEFT = 58; // room for lane and axis labels
const axisText = { fontFamily: fonts.medium, fontSize: AXIS, fill: palette.inkSoft } as const;

/** A chart card: what it shows, the one-line takeaway, then the picture (or why there is none). */
export function ChartCard({ title, takeaway, label, empty, caption, children }: { title: string; takeaway: string; label: string; empty?: string | null; caption?: string; children: (width: number) => ReactNode }) {
  const [width, setWidth] = useState(0);
  return (
    <Card style={styles.card}>
      <Label style={{ color: palette.terracotta }}>{title}</Label>
      <Text style={styles.takeaway}>{takeaway}</Text>
      {empty ? (
        <Body soft>{empty}</Body>
      ) : (
        <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} accessible accessibilityRole="image" accessibilityLabel={`${title}. ${label}`}>
          {width > 0 ? children(width) : null}
        </View>
      )}
      {caption ? <Text style={styles.caption}>{caption}</Text> : null}
    </Card>
  );
}

/** First, middle and last dates under a day axis (every weekday in a week). */
function DayAxis({ days, x, y }: { days: string[]; x: (i: number) => number; y: number }) {
  const idx = days.length <= 7 ? days.map((_, i) => i) : [0, Math.floor((days.length - 1) / 2), days.length - 1];
  return (
    <>
      {idx.map((i) => (
        <SvgText key={i} x={x(i)} y={y} textAnchor={days.length <= 7 ? 'middle' : i === 0 ? 'start' : i === days.length - 1 ? 'end' : 'middle'} {...axisText}>
          {days.length <= 7 ? weekday(days[i]) : shortDate(days[i])}
        </SvgText>
      ))}
    </>
  );
}

export type Lane<T extends string> = { key: T; label: string; color: string; hollow?: boolean };

/** One row per level (Good / Okay / Low), one dot per day in its row; a day without a reading stays empty. */
export function LaneStrip<T extends string>({ width, days, lanes, valueOf }: { width: number; days: Day[]; lanes: Lane<T>[]; valueOf: (d: Day) => T | null }) {
  const row = 26;
  const plot = width - LEFT - 8;
  const step = plot / days.length;
  const r = Math.max(2.5, Math.min(7, step * 0.38));
  const x = (i: number) => LEFT + step * (i + 0.5);
  const height = lanes.length * row + 24;
  return (
    <Svg width={width} height={height}>
      {lanes.map((l, li) => (
        <SvgText key={l.key} x={0} y={li * row + row / 2 + AXIS / 3} {...axisText}>
          {l.label}
        </SvgText>
      ))}
      {lanes.map((l, li) => (
        <Line key={l.key} x1={LEFT} x2={width - 8} y1={li * row + row / 2} y2={li * row + row / 2} stroke={palette.sand} strokeWidth={1} />
      ))}
      {days.map((d, i) => {
        const v = valueOf(d);
        const li = lanes.findIndex((l) => l.key === v);
        if (li < 0) return null;
        const l = lanes[li];
        return <Circle key={d.day} cx={x(i)} cy={li * row + row / 2} r={r} fill={l.hollow ? palette.surface : l.color} stroke={l.color} strokeWidth={l.hollow ? 1.5 : 0} />;
      })}
      <DayAxis days={days.map((d) => d.day)} x={x} y={height - 4} />
    </Svg>
  );
}

/** Minutes talked per day: one bar per day, nothing drawn on a day without a call. */
export function DayBars({ width, days, color }: { width: number; days: Day[]; color: string }) {
  const height = 140;
  const top = 18;
  const base = height - 24;
  const plot = width - LEFT - 8;
  const step = plot / days.length;
  const max = Math.max(1, ...days.map((d) => d.minutes));
  const bw = Math.max(1, step - 2); // 2px gap between bars
  const x = (i: number) => LEFT + step * (i + 0.5);
  return (
    <Svg width={width} height={height}>
      <SvgText x={0} y={top + AXIS / 3} {...axisText}>{`${max} min`}</SvgText>
      <SvgText x={0} y={base} {...axisText}>
        0
      </SvgText>
      <Line x1={LEFT} x2={width - 8} y1={top} y2={top} stroke={palette.sand} strokeWidth={1} />
      <Line x1={LEFT} x2={width - 8} y1={base} y2={base} stroke={palette.sandDeep} strokeWidth={1} />
      {days.map((d, i) => {
        if (!d.minutes) return null;
        const h = ((base - top) * d.minutes) / max;
        return <Rect key={d.day} x={x(i) - bw / 2} y={base - h} width={bw} height={h} rx={Math.min(3, bw / 2)} fill={color} />;
      })}
      <DayAxis days={days.map((d) => d.day)} x={x} y={height - 4} />
    </Svg>
  );
}

/** Small multiples: one row of bars per measure, each bar labelled with its number. */
export function BucketBars({ width, buckets, rows }: { width: number; buckets: Bucket[]; rows: { label: string; color: string; value: (b: Bucket) => number }[] }) {
  const rowH = 74;
  const height = rows.length * rowH + 22;
  const plot = width - LEFT - 8;
  const step = plot / buckets.length;
  const bw = Math.max(2, Math.min(28, step - 4));
  const x = (i: number) => LEFT + step * (i + 0.5);
  const every = Math.ceil(buckets.length / Math.max(1, Math.floor(plot / 52))); // keep date labels apart
  return (
    <Svg width={width} height={height}>
      {rows.map((r, ri) => {
        const top = ri * rowH + 16;
        const base = top + rowH - 26;
        const max = Math.max(1, ...buckets.map(r.value));
        return (
          <G key={r.label}>
            <SvgText x={0} y={base - 4} {...axisText}>
              {r.label}
            </SvgText>
            <Line x1={LEFT} x2={width - 8} y1={base} y2={base} stroke={palette.sandDeep} strokeWidth={1} />
            {buckets.map((b, i) => {
              const v = r.value(b);
              const h = ((base - top - 4) * v) / max;
              return (
                <G key={b.from}>
                  {v ? <Rect x={x(i) - bw / 2} y={base - h} width={bw} height={h} rx={Math.min(4, bw / 2)} fill={r.color} /> : null}
                  <SvgText x={x(i)} y={base - h - 4} textAnchor="middle" fontFamily={fonts.semibold} fontSize={AXIS - 1} fill={palette.ink}>
                    {v}
                  </SvgText>
                </G>
              );
            })}
          </G>
        );
      })}
      {buckets.map((b, i) =>
        i % every === 0 ? (
          <SvgText key={b.from} x={x(i)} y={height - 4} textAnchor="middle" {...axisText}>
            {b.label}
          </SvgText>
        ) : null,
      )}
    </Svg>
  );
}

/** Taken / missed / not confirmed as one bar, each part named under it. */
export function DoseBar({ width, taken, missed, unconfirmed }: { width: number; taken: number; missed: number; unconfirmed: number }) {
  const total = Math.max(1, taken + missed + unconfirmed);
  const parts = [
    { label: 'Taken', n: taken, color: palette.leaf },
    { label: 'Missed', n: missed, color: palette.marigold },
    { label: 'Not confirmed', n: unconfirmed, color: palette.control },
  ].filter((p) => p.n);
  let at = 0;
  return (
    <View style={{ gap: space.xs }}>
      <Svg width={width} height={22}>
        {parts.map((p) => {
          const w = (width * p.n) / total;
          const rect = <Rect key={p.label} x={at} y={0} width={Math.max(0, w - 2)} height={22} rx={4} fill={p.color} />;
          at += w;
          return rect;
        })}
      </Svg>
      <View style={styles.keys}>
        {parts.map((p) => (
          <View key={p.label} style={styles.key}>
            <View style={[styles.swatch, { backgroundColor: p.color }]} />
            <Text style={styles.keyText}>{`${p.label} ${p.n}`}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Memory game: each game's score (0-3) as a dot, the 7-game average as a line that breaks over long gaps. */
/** Game scores with their 7-game average. `max` is the top of the scale: 3 words, or the most things named. */
export function RecallChart({ width, days, games, max = 3, unit = 'word' }: { width: number; days: Day[]; games: Game[]; max?: number; unit?: string }) {
  const height = 150;
  const top = 12;
  const base = height - 28;
  const plot = width - LEFT - 8;
  const step = plot / days.length;
  const index = new Map(days.map((d, i) => [d.day, i]));
  const x = (day: string) => LEFT + step * ((index.get(day) ?? 0) + 0.5);
  const y = (v: number) => base - ((base - top) * v) / max;
  const ticks = max === 3 ? [0, 1, 2, 3] : [0, Math.round(max / 2), max];
  // a line only between games at most 3 days apart
  const runs: Game[][] = [];
  games.forEach((g, i) => {
    const prev = games[i - 1];
    if (prev && (index.get(g.day) ?? 0) - (index.get(prev.day) ?? 0) <= 3) runs[runs.length - 1].push(g);
    else runs.push([g]);
  });
  const last = games.at(-1);
  return (
    <Svg width={width} height={height}>
      {ticks.map((v) => (
        <G key={v}>
          <Line x1={LEFT} x2={width - 8} y1={y(v)} y2={y(v)} stroke={v ? palette.sand : palette.sandDeep} strokeWidth={1} />
          <SvgText x={0} y={y(v) + AXIS / 3} {...axisText}>
            {v === 1 ? `1 ${unit}` : `${v} ${unit}s`}
          </SvgText>
        </G>
      ))}
      {games.map((g, i) => (
        <Circle key={`${g.day}-${i}`} cx={x(g.day)} cy={y(g.score)} r={Math.max(2.5, Math.min(5, step * 0.3))} fill={palette.control} />
      ))}
      {runs
        .filter((r) => r.length > 1)
        .map((r) => (
          <Polyline key={r[0].day} points={r.map((g) => `${x(g.day)},${y(g.avg)}`).join(' ')} fill="none" stroke={palette.peacock} strokeWidth={2} strokeLinejoin="round" />
        ))}
      {last ? (
        <SvgText x={Math.min(x(last.day), width - 8)} y={Math.max(top + AXIS, y(last.avg) - 8)} textAnchor="end" fontFamily={fonts.semibold} fontSize={AXIS} fill={palette.ink}>
          7-game average
        </SvgText>
      ) : null}
      <DayAxis days={days.map((d) => d.day)} x={(i) => LEFT + step * (i + 0.5)} y={height - 4} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, flexGrow: 1, flexBasis: 420 },
  takeaway: { fontFamily: fonts.semibold, fontSize: F.body, lineHeight: F.body * F.lineHeight, color: palette.ink },
  caption: { fontFamily: fonts.regular, fontSize: F.caption, lineHeight: F.caption * 1.45, color: palette.inkSoft },
  keys: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  key: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  keyText: { fontFamily: fonts.medium, fontSize: F.caption + 1, color: palette.ink },
});
