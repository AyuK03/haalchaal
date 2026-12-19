import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { density, fonts, palette, radius, shadow, space } from '@/ui/tokens';

// Placeholder home while the Aangan screens go through mockup review.
export default function Home() {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.page}>
        <Text accessibilityRole="header" style={styles.brand}>
          हालचाल
        </Text>
        <Text style={styles.title}>HaalChaal</Text>
        <Text style={styles.lead}>
          A daily Hindi voice companion for elderly parents living alone, and a calm view for their family.
        </Text>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>साथी रोज़ हालचाल पूछेगी</Text>
          <Text style={styles.body}>Saathi will call every day, ask about the day in Hindi, and keep the family close.</Text>
        </View>
        <Text style={styles.note}>Early build: screens are in design review.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const d = density.family;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.paper },
  page: { padding: space.lg, gap: space.md, maxWidth: 640, width: '100%', alignSelf: 'center' },
  brand: { fontFamily: fonts.extrabold, fontSize: 56, color: palette.terracotta, marginTop: space.xl },
  title: { fontFamily: fonts.bold, fontSize: d.title, color: palette.ink },
  lead: { fontFamily: fonts.regular, fontSize: d.lead, lineHeight: d.lead * d.lineHeight, color: palette.inkSoft },
  card: {
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.sm,
    borderWidth: 1,
    borderColor: palette.sandDeep,
    ...shadow.card,
  },
  cardTitle: { fontFamily: fonts.bold, fontSize: density.parent.lead, color: palette.ink },
  body: { fontFamily: fonts.regular, fontSize: d.body, lineHeight: d.body * d.lineHeight, color: palette.ink },
  note: { fontFamily: fonts.medium, fontSize: d.caption, color: palette.inkSoft },
});
