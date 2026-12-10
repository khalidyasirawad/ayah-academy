import { Redirect } from 'expo-router';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Notice, Panel, SchoolButton, SchoolHeader, schoolColors } from '@/components/school-ui';
import { errorMessage } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import { Fonts } from '@/constants/theme';

export default function AccessPendingScreen() {
  const { session, profile, loading, profileError, refreshProfile, signOut } = useAuth();
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  if (loading) return null;
  if (!session || !profile) return <Redirect href="/" />;
  if (profile.access_status === 'approved') return <Redirect href="/(portal)/dashboard" />;

  async function handleRefresh() {
    setRefreshing(true);
    setError('');
    try {
      await refreshProfile();
    } catch (refreshError) {
      setError(errorMessage(refreshError));
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    setError('');
    try {
      await signOut();
    } catch (signOutError) {
      setError(errorMessage(signOutError));
    } finally {
      setSigningOut(false);
    }
  }

  const rejected = profile.access_status === 'rejected';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
        <SchoolHeader
          title={rejected ? 'تعذّر اعتماد طلب الانضمام' : 'طلبك قيد المراجعة'}
          subtitle="أكاديمية آية"
        />
        <Panel>
          <Text style={styles.message}>
            {rejected
              ? 'لم تتم الموافقة على طلب الانضمام حالياً. تواصل مع إدارة التطبيق إذا كنت تعتقد أن هذا القرار غير صحيح.'
              : 'وصل طلبك إلى إدارة التطبيق. ستتمكن من استخدام محتوى المدرسة بعد مراجعة بياناتك واعتماد الحساب.'}
          </Text>
          <Text style={styles.detail}>الاسم: {profile.full_name}</Text>
          <Text style={styles.detail}>البريد: {profile.email ?? 'غير متاح'}</Text>
          {profile.external_school ? (
            <Text style={styles.detail}>المدرسة: {profile.external_school}</Text>
          ) : null}
          {profile.external_state ? (
            <Text style={styles.detail}>الولاية: {profile.external_state}</Text>
          ) : null}
        </Panel>
        {error ? <Notice message={error} /> : null}
        {profileError ? <Notice message={profileError} /> : null}
        <SchoolButton
          label="تحقق من حالة الطلب"
          onPress={() => void handleRefresh()}
          loading={refreshing}
          disabled={refreshing || signingOut}
        />
        <SchoolButton
          label="تسجيل الخروج"
          onPress={() => void handleSignOut()}
          loading={signingOut}
          disabled={refreshing}
          secondary
        />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: schoolColors.background,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 24,
  },
  inner: {
    width: '100%',
    maxWidth: 700,
  },
  message: {
    color: '#25354A',
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 22,
    textAlign: 'right',
    marginBottom: 10,
  },
  detail: {
    color: '#526174',
    fontFamily: Fonts.regular,
    fontSize: 11,
    lineHeight: 20,
    textAlign: 'right',
  },
});
