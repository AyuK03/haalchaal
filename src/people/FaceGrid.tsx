import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { Phone, Volume2 } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { callNow } from '@/help/send';
import type { CareProfile } from '@/profile/schema';
import { Button } from '@/ui/components';
import { density, fonts, palette, radius, space } from '@/ui/tokens';
import { speakHindi } from '@/voice/hindi';
import { PersonPhoto } from './PersonPhoto';
import { whoLine, type Person } from './who';

const P = density.parent;

/** A number to call: the person's own, or an emergency contact with the same name. */
const phoneFor = (x: Person, profile: CareProfile | null) =>
  x.phone ?? profile?.emergencyContacts.find((c) => c.name.trim().toLowerCase() === x.name.trim().toLowerCase())?.phone;

/**
 * The family's faces, two to a row. A tap opens the person big, says who it is
 * ("ये रोहित हैं। रिश्ता: बेटा। …") for days when a face is hard to place, and offers a call.
 */
export function FaceGrid({ people, urls, profile, size = 116 }: { people: Person[]; urls: Record<string, string>; profile: CareProfile | null; size?: number }) {
  const [open, setOpen] = useState<Person | null>(null);
  const show = (x: Person) => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
    setOpen(x);
    speakHindi(whoLine(x));
  };
  const close = () => {
    Speech.stop();
    setOpen(null);
  };
  const phone = open ? phoneFor(open, profile) : undefined;

  return (
    <>
      <View style={styles.grid}>
        {people.map((x, i) => (
          <View key={`${x.name}-${i}`} style={styles.cell}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${x.name}${x.relation ? `, ${x.relation}` : ''}`}
              accessibilityHint="Says who this is"
              onPress={() => show(x)}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            >
              <PersonPhoto name={x.name} path={x.photoUri} url={x.photoUri ? urls[x.photoUri] : undefined} size={size} />
              <Text style={styles.name} numberOfLines={1}>
                {x.name}
              </Text>
            </Pressable>
          </View>
        ))}
      </View>

      <Modal visible={!!open} animationType="fade" onRequestClose={close}>
        <SafeAreaView style={styles.sheet}>
          {open ? (
            <ScrollView contentContainerStyle={styles.sheetInner}>
              <Animated.View entering={ZoomIn.duration(300)}>
                <PersonPhoto name={open.name} path={open.photoUri} url={open.photoUri ? urls[open.photoUri] : undefined} size={220} />
              </Animated.View>
              <Text accessibilityRole="header" style={styles.bigName}>
                {open.name}
              </Text>
              {open.relation ? <Text style={styles.bigRelation}>{open.relation}</Text> : null}
              {open.about ? <Text style={styles.about}>{open.about}</Text> : null}
              <View style={{ gap: space.md, alignSelf: 'stretch', marginTop: space.md }}>
                {phone ? (
                  <Button mode="parent" variant="answer" label={`${open.name} को फ़ोन करें`} icon={<Phone color={palette.white} size={26} />} hint={`Calls ${open.name}`} onPress={() => callNow(phone)} />
                ) : null}
                <Button mode="parent" variant="quiet" label="फिर से सुनें" icon={<Volume2 color={palette.ink} size={26} />} hint="Says who this is again" onPress={() => speakHindi(whoLine(open))} />
                <Button mode="parent" variant="quiet" label="वापस" hint="Back" onPress={close} />
              </View>
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space.xs },
  cell: { width: '50%', padding: space.xs },
  tile: { alignItems: 'center', gap: space.xs, paddingVertical: space.sm, borderRadius: radius.lg },
  pressed: { backgroundColor: palette.sand },
  name: { fontFamily: fonts.bold, fontSize: P.body, lineHeight: P.body * 1.3, color: palette.ink },
  sheet: { flex: 1, backgroundColor: palette.paper },
  sheetInner: { alignItems: 'center', padding: space.lg, gap: space.sm },
  bigName: { fontFamily: fonts.bold, fontSize: P.title + 4, lineHeight: (P.title + 4) * 1.3, color: palette.ink, marginTop: space.md },
  bigRelation: { fontFamily: fonts.semibold, fontSize: P.body + 2, lineHeight: (P.body + 2) * 1.3, color: palette.inkSoft },
  about: { fontFamily: fonts.regular, fontSize: P.body, lineHeight: P.body * 1.45, color: palette.ink, textAlign: 'center' },
});
