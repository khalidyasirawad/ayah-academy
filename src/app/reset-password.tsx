import { useURL } from 'expo-linking';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Notice, SchoolButton, SchoolField, schoolColors } from '@/components/school-ui';
import { Fonts } from '@/constants/theme';
import { errorMessage, requireSupabase, supabaseConfigurationReady } from '@/lib/supabase';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const callbackUrl = useURL();
  const processedUrl = useRef('');
  const [callbackReady, setCallbackReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const establishRecoverySession = useCallback(async (url: string) => {
    setError('');
    if (!supabaseConfigurationReady) {
      setError('إعداد الاتصال بـ Supabase غير مكتمل.');
      return;
    }

    try {
      const parsed = new URL(url);
      const query = parsed.searchParams;
      const fragment = new URLSearchParams(parsed.hash.replace(/^#/, ''));
      const errorDescription =
        query.get('error_description') ?? fragment.get('error_description');
      if (errorDescription) throw new Error(errorDescription);

      const client = requireSupabase();
      const code = query.get('code');
      const tokenHash = query.get('token_hash');
      const accessToken = fragment.get('access_token');
      const refreshToken = fragment.get('refresh_token');

      if (code) {
        const { error: exchangeError } = await client.auth.exchangeCodeForSession(code);
        if (exchangeError) throw exchangeError;
      } else if (tokenHash && query.get('type') === 'recovery') {
        const { error: verifyError } = await client.auth.verifyOtp({
          token_hash: tokenHash,
          type: 'recovery',
        });
        if (verifyError) throw verifyError;
      } else if (accessToken && refreshToken) {
        const { error: sessionError } = await client.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (sessionError) throw sessionError;
      } else {
        throw new Error('رابط الاستعادة غير مكتمل أو منتهي الصلاحية. اطلب رابطاً جديداً.');
      }

      setCallbackReady(true);
    } catch (callbackError) {
      setError(errorMessage(callbackError));
    }
  }, []);

  useEffect(() => {
    if (!callbackUrl || processedUrl.current === callbackUrl) return;
    processedUrl.current = callbackUrl;
    const timer = setTimeout(() => {
      void establishRecoverySession(callbackUrl);
    }, 0);
    return () => clearTimeout(timer);
  }, [callbackUrl, establishRecoverySession]);

  async function updatePassword() {
    setError('');
    if (password.length < 8) {
      setError('يجب أن تتكون كلمة المرور من ٨ أحرف على الأقل.');
      return;
    }
    if (password !== confirmPassword) {
      setError('كلمتا المرور غير متطابقتين.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateError } = await requireSupabase().auth.updateUser({ password });
      if (updateError) throw updateError;
      router.replace('/(portal)/dashboard');
    } catch (updateFailure) {
      setError(errorMessage(updateFailure));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <Text style={styles.brand}>أكاديمية آية</Text>
        <Text style={styles.title}>تعيين كلمة مرور جديدة</Text>
        <Text style={styles.subtitle}>اختر كلمة مرور آمنة لا تقل عن ٨ أحرف.</Text>
        {error ? <Notice message={error} /> : null}
        {!callbackReady ? (
          error ? (
            <SchoolButton
              label="العودة إلى تسجيل الدخول"
              onPress={() => router.replace('/')}
              secondary
            />
          ) : (
            <Text style={styles.loading}>جارٍ التحقق من رابط الاستعادة…</Text>
          )
        ) : (
          <>
            <SchoolField
              label="كلمة المرور الجديدة"
              placeholder="٨ أحرف على الأقل"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
            />
            <SchoolField
              label="تأكيد كلمة المرور"
              placeholder="أعد كتابة كلمة المرور"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              onSubmitEditing={() => void updatePassword()}
            />
            <SchoolButton
              label="حفظ كلمة المرور"
              onPress={() => void updatePassword()}
              loading={submitting}
            />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: schoolColors.background,
  },
  content: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 22,
  },
  brand: {
    color: schoolColors.primary,
    fontFamily: Fonts.bold,
    fontSize: 18,
    textAlign: 'right',
  },
  title: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 23,
    textAlign: 'right',
    marginTop: 26,
  },
  subtitle: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 11,
    textAlign: 'right',
    marginTop: 5,
    marginBottom: 19,
  },
  loading: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 24,
  },
});
