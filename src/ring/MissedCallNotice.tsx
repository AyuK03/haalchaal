import { useState } from 'react';
import { Text } from 'react-native';

import { readRingLog, Ring } from '../../modules/haalchaal-ring';
import { ringReport } from './report';
import { Body, Card } from '@/ui/components';
import { fonts, palette } from '@/ui/tokens';

/** Shown when the most recent daily call did not ring, with the usual cause and fix. */
export function MissedCallNotice() {
  const [missed] = useState(() => {
    if (!Ring) return false;
    const rows = ringReport(Ring.getDailyTimes(), Ring.getSince(), Date.now(), readRingLog()).rows;
    return rows.length > 0 && rows[rows.length - 1].status === 'missed';
  });
  if (!missed) return null;
  return (
    <Card tone="sand" style={{ gap: 6 }}>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.bold, fontSize: 18, color: palette.ink }}>
        The last daily call did not ring
      </Text>
      <Body>
        On OnePlus, Oppo, Vivo and Xiaomi phones, swiping HaalChaal away in Recent apps switches its alarms off. Opening the app has switched
        them back on. To stop it happening: open Recent apps, long-press HaalChaal and tap Lock.
      </Body>
    </Card>
  );
}
