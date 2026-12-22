import { StyleSheet, View } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '@/lib/theme';
import { useStore } from '@/lib/store';
import { TAB_BAR_HEIGHT, type IconName } from '@/components/ui';

const ICONS: Record<string, [IconName, IconName]> = {
  index: ['today', 'today-outline'],
  log: ['add-circle', 'add-circle-outline'],
  analytics: ['stats-chart', 'stats-chart-outline'],
  planner: ['calendar', 'calendar-outline'],
  assistant: ['sparkles', 'sparkles-outline'],
};

/** Frosted black tab bar. */
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const hydrated = useStore((s) => s.hydrated);
  const profileId = useStore((s) => s.profileId);
  // No profile on this phone yet: the tabs have nothing to show, go set one up.
  if (hydrated && !profileId) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        sceneStyle: { backgroundColor: palette.bg },
        tabBarActiveTintColor: palette.ink,
        tabBarInactiveTintColor: palette.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarStyle: {
          position: 'absolute',
          height: TAB_BAR_HEIGHT + insets.bottom,
          paddingBottom: insets.bottom,
          paddingTop: 6,
          backgroundColor: 'transparent',
          borderTopColor: palette.line,
          borderTopWidth: StyleSheet.hairlineWidth,
          elevation: 0,
        },
        tabBarBackground: () => (
          <View style={StyleSheet.absoluteFill}>
            <BlurView intensity={60} tint="dark" experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.72)' }]} />
          </View>
        ),
        tabBarIcon: ({ focused, color }) => {
          const pair = ICONS[route.name] ?? ICONS.index;
          return <Ionicons name={focused ? pair[0] : pair[1]} size={22} color={color} />;
        },
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Today' }} />
      <Tabs.Screen name="log" options={{ title: 'Log' }} />
      <Tabs.Screen name="analytics" options={{ title: 'Analytics' }} />
      <Tabs.Screen name="planner" options={{ title: 'Planner' }} />
      <Tabs.Screen name="assistant" options={{ title: 'Coach' }} />
    </Tabs>
  );
}
