import { Tabs } from 'expo-router';
import { BookOpen, LineChart, MessageCircle, Sun } from 'lucide-react-native';

import { fonts, palette } from '@/ui/tokens';

// The family app's four places, one tap apart, as in any app they already use.
// Everything else (notes, settings, profile, pairing) opens from Today.
const HIDDEN = ['notes', 'settings', 'join', 'pair', 'profile/index', 'profile/[section]'];
const NO_BAR = new Set(['join', 'pair']);

export default function FamilyTabs() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: palette.paper },
        tabBarActiveTintColor: palette.terracotta,
        tabBarInactiveTintColor: palette.inkSoft,
        // minHeight, not height: phones with a gesture bar still get their extra bottom space.
        tabBarStyle: { backgroundColor: palette.surface, borderTopColor: palette.sandDeep, minHeight: 64 },
        tabBarItemStyle: { paddingTop: 4, paddingBottom: 6 },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 16 }, // Mukta's tall default line is clipped by the bar
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: ({ color }) => <Sun color={color} size={22} /> }} />
      <Tabs.Screen name="coach" options={{ title: 'Tonight', tabBarIcon: ({ color }) => <MessageCircle color={color} size={22} /> }} />
      <Tabs.Screen name="stories" options={{ title: 'Stories', tabBarIcon: ({ color }) => <BookOpen color={color} size={22} /> }} />
      <Tabs.Screen name="trends" options={{ title: 'Trends', tabBarIcon: ({ color }) => <LineChart color={color} size={22} /> }} />
      {HIDDEN.map((name) => (
        <Tabs.Screen key={name} name={name} options={{ href: null, ...(NO_BAR.has(name) ? { tabBarStyle: { display: 'none' } } : {}) }} />
      ))}
    </Tabs>
  );
}
