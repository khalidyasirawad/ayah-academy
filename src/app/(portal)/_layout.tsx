import { Redirect, Tabs } from 'expo-router';
import { Text } from 'react-native';

import { schoolColors } from '@/components/school-ui';
import { Fonts } from '@/constants/theme';
import { useAuth } from '@/providers/auth-provider';

const icons: Record<string, string> = {
  dashboard: '⌂',
  schedule: '▦',
  lessons: '▤',
  videos: '▶',
  teachers: '✉',
  portal: '⚙',
};

export default function PortalLayout() {
  const { session, profile, loading } = useAuth();
  if (loading) return null;
  if (!session || !profile) return <Redirect href="/" />;

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: schoolColors.accent,
        tabBarInactiveTintColor: schoolColors.textSecondary,
        tabBarStyle: {
          height: 66,
          paddingTop: 6,
          paddingBottom: 7,
          borderTopColor: schoolColors.border,
          backgroundColor: '#ffffff',
        },
        tabBarLabelStyle: {
          fontFamily: Fonts.medium,
          fontSize: 9,
        },
        tabBarIcon: ({ color }) => (
          <Text style={{ color, fontSize: 18, fontFamily: Fonts.semiBold }}>{icons[route.name]}</Text>
        ),
      })}>
      <Tabs.Screen name="dashboard" options={{ title: 'الرئيسية', tabBarLabel: 'الرئيسية' }} />
      <Tabs.Screen name="schedule" options={{ title: 'الجدول', tabBarLabel: 'الجدول' }} />
      <Tabs.Screen name="lessons" options={{ title: 'الدروس', tabBarLabel: 'الدروس' }} />
      <Tabs.Screen name="videos" options={{ title: 'الفيديوهات', tabBarLabel: 'الفيديوهات' }} />
      <Tabs.Screen name="teachers" options={{ title: 'المعلمون', tabBarLabel: 'المعلمون' }} />
      <Tabs.Screen
        name="portal"
        options={{
          title: profile.role === 'student' ? 'حسابي' : 'بوابة المعلم',
          tabBarLabel: profile.role === 'student' ? 'حسابي' : 'النشر',
        }}
      />
    </Tabs>
  );
}
