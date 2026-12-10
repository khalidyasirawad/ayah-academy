import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Notice, SchoolButton, SchoolField, schoolColors } from '@/components/school-ui';
import { errorMessage, supabaseConfigurationReady } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import { Fonts } from '@/constants/theme';

type AuthMode = 'signIn' | 'signUp' | 'reset';
type SignupType = 'student' | 'teacher';
type InstitutionType = 'ayah' | 'external';

export default function AuthScreen() {
  const { session, profile, loading, profileError, signIn, signUp, signOut, resetPassword } =
    useAuth();
  const [mode, setMode] = useState<AuthMode>('signIn');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signupType, setSignupType] = useState<SignupType>('student');
  const [institutionType, setInstitutionType] = useState<InstitutionType | null>(null);
  const [externalState, setExternalState] = useState('');
  const [externalSchool, setExternalSchool] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [teacherSubject, setTeacherSubject] = useState('');
  const [teacherPhone, setTeacherPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeKind, setNoticeKind] = useState<'error' | 'success' | 'info'>('error');
  const [signOutError, setSignOutError] = useState('');

  if (session && profile) {
    return profile.access_status === 'approved' ? (
      <Redirect href="/(portal)/dashboard" />
    ) : (
      <Redirect href="/access-pending" />
    );
  }

  async function handleSubmit() {
    setNotice('');
    const selectedInstitutionType: InstitutionType = institutionType ?? 'ayah';
    if (!supabaseConfigurationReady) {
      setNoticeKind('error');
      setNotice('أضف رابط Supabase ومفتاح النشر إلى ملف .env.local ثم أعد تشغيل Expo.');
      return;
    }
    if (!email.trim()) {
      setNoticeKind('error');
      setNotice('أدخل البريد الإلكتروني.');
      return;
    }
    if (mode === 'signUp' && fullName.trim().length < 2) {
      setNoticeKind('error');
      setNotice('أدخل الاسم الكامل.');
      return;
    }
    if (mode === 'signUp' && !institutionType) {
      setNoticeKind('error');
      setNotice('اختر أولاً إن كنت من أكاديمية آية أو من مدرسة أخرى.');
      return;
    }
    if (mode === 'signUp' && institutionType === 'external') {
      if (externalState.trim().length < 2 || externalSchool.trim().length < 2) {
        setNoticeKind('error');
        setNotice('أدخل الولاية واسم المدرسة.');
        return;
      }
      if (!gradeLevel.trim()) {
        setNoticeKind('error');
        setNotice('أدخل الصف أو المرحلة الدراسية.');
        return;
      }
      if (contactPhone.trim() && (contactPhone.trim().length < 7 || contactPhone.trim().length > 25)) {
        setNoticeKind('error');
        setNotice('أدخل رقم هاتف صحيحاً أو اترك الحقل فارغاً.');
        return;
      }
    }
    if (mode === 'signUp' && institutionType === 'ayah' && signupType === 'teacher') {
      if (teacherSubject.trim().length < 2) {
        setNoticeKind('error');
        setNotice('أدخل المادة أو التخصص الذي تدرّسه.');
        return;
      }
      if (teacherPhone.trim().length < 7 || teacherPhone.trim().length > 25) {
        setNoticeKind('error');
        setNotice('أدخل رقم هاتف صحيحاً يتراوح بين ٧ و٢٥ خانة.');
        return;
      }
    }
    if (mode !== 'reset' && password.length < 8) {
      setNoticeKind('error');
      setNotice('يجب أن تتكون كلمة المرور من ٨ أحرف على الأقل.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signUp') {
        const needsEmailConfirmation = await signUp({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          institutionType: selectedInstitutionType,
          ...(selectedInstitutionType === 'external'
            ? {
                state: externalState.trim(),
                school: externalSchool.trim(),
                gradeLevel: gradeLevel.trim(),
                phone: contactPhone.trim(),
              }
            : {}),
          ...(selectedInstitutionType === 'ayah' && signupType === 'teacher'
            ? {
                teacherDetails: {
                  subject: teacherSubject.trim(),
                  workEmail: email.trim(),
                  phone: teacherPhone.trim(),
                },
              }
            : {}),
        });
        setNoticeKind('success');
        setNotice(
          selectedInstitutionType === 'external'
            ? needsEmailConfirmation
              ? 'تم إرسال طلب الانضمام. أكّد بريدك الإلكتروني، وستراجع إدارة التطبيق بيانات المدرسة قبل فتح المحتوى.'
              : 'تم إرسال طلب الانضمام. ستراجع إدارة التطبيق بيانات المدرسة قبل فتح المحتوى.'
            : signupType === 'teacher'
            ? needsEmailConfirmation
              ? 'تم إرسال طلب حساب المعلم. أكّد بريدك الإلكتروني، وستراجع الإدارة طلبك قبل تفعيل صلاحيات المعلم.'
              : 'تم إرسال طلب حساب المعلم. ستتمكن من استخدام أدوات المعلم بعد اعتماد الإدارة.'
            : needsEmailConfirmation
              ? 'تم إنشاء الحساب. افتح رسالة تأكيد البريد الإلكتروني ثم سجّل الدخول.'
              : 'تم إنشاء حساب الطالب. جارٍ فتح البوابة.',
        );
        if (!needsEmailConfirmation) setMode('signIn');
      } else if (mode === 'reset') {
        await resetPassword(email.trim());
        setNoticeKind('success');
        setNotice('إذا كان البريد مسجلاً، فستصلك رسالة لإعادة تعيين كلمة المرور.');
        setMode('signIn');
      } else {
        await signIn(email.trim(), password);
      }
    } catch (error) {
      setNoticeKind('error');
      setNotice(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  if (session && profileError) {
    async function handleSignOut() {
      setSignOutError('');
      try {
        await signOut();
      } catch (signOutFailure) {
        setSignOutError(errorMessage(signOutFailure));
      }
    }

    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <ScrollView
          contentContainerStyle={styles.centeredScrollContent}
          keyboardShouldPersistTaps="handled">
          <View style={styles.centered}>
            <Text style={styles.brand}>أكاديمية آية</Text>
            <Notice message={profileError} />
            {signOutError ? <Notice message={signOutError} /> : null}
            <SchoolButton label="تسجيل الخروج" onPress={() => void handleSignOut()} />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
      <View style={styles.content}>
        <View style={styles.brandRow}>
          <Image
            accessibilityLabel="شعار أكاديمية آية"
            resizeMode="contain"
            source={require('../../assets/branding/ayah-logo.png')}
            style={styles.brandLogo}
          />
        </View>

        <Text style={styles.kicker}>مساحة آمنة للتعلّم والتواصل</Text>
        <Text style={styles.title}>
          {mode === 'signUp' ? 'ابدأ رحلتك معنا' : mode === 'reset' ? 'استعادة الحساب' : 'مرحباً بعودتك'}
        </Text>
        <Text style={styles.subtitle}>
          {mode === 'signUp'
            ? signupType === 'teacher'
              ? 'أرسل طلبك مع بياناتك المهنية. صلاحيات المعلم تُفعّل بعد اعتماد الإدارة.'
              : 'أنشئ حساب طالب لمتابعة الدروس والفيديوهات والتواصل مع المعلمين.'
            : mode === 'reset'
              ? 'أدخل بريدك الإلكتروني لاستلام رابط إعادة تعيين كلمة المرور.'
              : 'سجّل الدخول إلى الدروس وآخر أخبار مجتمع المدرسة.'}
        </Text>

        {!supabaseConfigurationReady ? (
          <Notice
            kind="info"
            message="يلزم إعداد مشروع Supabase أولاً. انسخ .env.example إلى .env.local، وأدخل رابط المشروع ومفتاح النشر العام، ثم أعد تشغيل Expo."
          />
        ) : null}
        {notice ? <Notice message={notice} kind={noticeKind} /> : null}
        {loading ? <Text style={styles.loading}>جارٍ التحقق من الحساب…</Text> : null}

        <View style={styles.form}>
          {mode === 'signUp' && !institutionType ? (
            <View style={styles.organizationChoices}>
              <Text style={styles.choiceTitle}>قبل إنشاء الحساب، اختر ما يناسبك</Text>
              <OrganizationOption
                title="أنا من مدرسة أخرى في السودان"
                description="أرسل طلب انضمام لمتابعة المحتوى التعليمي."
                onPress={() => {
                  setInstitutionType('external');
                  setSignupType('student');
                }}
              />
              <OrganizationOption
                title="أنا من أكاديمية آية"
                description="تابع كطالب أو أرسل طلب حساب معلم."
                onPress={() => {
                  setInstitutionType('ayah');
                  setSignupType('student');
                }}
              />
            </View>
          ) : mode === 'signUp' ? (
            <>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setInstitutionType(null);
                  setNotice('');
                }}>
                <Text style={styles.changeChoice}>تغيير الاختيار</Text>
              </Pressable>
              {institutionType === 'ayah' ? (
                <View style={styles.signupTypeRow}>
                  <SignupTypeOption
                    label="طالب"
                    selected={signupType === 'student'}
                    onPress={() => setSignupType('student')}
                  />
                  <SignupTypeOption
                    label="طلب حساب معلم"
                    selected={signupType === 'teacher'}
                    onPress={() => setSignupType('teacher')}
                  />
                </View>
              ) : (
                <Text style={styles.externalIntro}>
                  املأ بياناتك الدراسية. ستراجع الإدارة الطلب قبل فتح محتوى التطبيق.
                </Text>
              )}
              <SchoolField
                label="الاسم الكامل"
                placeholder={
                  institutionType === 'external'
                    ? 'اسم الطالب'
                    : signupType === 'teacher'
                      ? 'اسم المعلم'
                      : 'اسم الطالب'
                }
                value={fullName}
                onChangeText={setFullName}
                autoComplete="name"
                textContentType="name"
                returnKeyType="next"
              />
              {institutionType === 'external' ? (
                <>
                  <SchoolField
                    label="الولاية"
                    placeholder="مثال: ولاية الخرطوم"
                    value={externalState}
                    onChangeText={setExternalState}
                    maxLength={100}
                    returnKeyType="next"
                  />
                  <SchoolField
                    label="اسم المدرسة"
                    placeholder="اسم المدرسة في السودان"
                    value={externalSchool}
                    onChangeText={setExternalSchool}
                    maxLength={160}
                    returnKeyType="next"
                  />
                  <SchoolField
                    label="الصف أو المرحلة"
                    placeholder="مثال: الصف الثالث الثانوي"
                    value={gradeLevel}
                    onChangeText={setGradeLevel}
                    maxLength={80}
                    returnKeyType="next"
                  />
                  <SchoolField
                    label="رقم الهاتف (اختياري)"
                    placeholder="مثال: +249..."
                    value={contactPhone}
                    onChangeText={setContactPhone}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    textContentType="telephoneNumber"
                    maxLength={25}
                    returnKeyType="next"
                  />
                </>
              ) : signupType === 'teacher' ? (
                <>
                  <SchoolField
                    label="المادة أو التخصص"
                    placeholder="مثال: الفيزياء"
                    value={teacherSubject}
                    onChangeText={setTeacherSubject}
                    maxLength={100}
                    returnKeyType="next"
                  />
                  <SchoolField
                    label="رقم الهاتف"
                    placeholder="مثال: +249..."
                    value={teacherPhone}
                    onChangeText={setTeacherPhone}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    textContentType="telephoneNumber"
                    maxLength={25}
                    returnKeyType="next"
                  />
                </>
              ) : null}
            </>
          ) : null}
          {(mode !== 'signUp' || institutionType !== null) ? <SchoolField
            label={mode === 'signUp' && signupType === 'teacher' ? 'البريد الوظيفي (للدخول)' : 'البريد الإلكتروني'}
            placeholder="name@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            textAlign="left"
            returnKeyType={mode === 'reset' ? 'done' : 'next'}
          /> : null}
          {mode !== 'reset' && (mode !== 'signUp' || institutionType !== null) ? (
            <SchoolField
              label="كلمة المرور"
              placeholder="٨ أحرف على الأقل"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
              textContentType={mode === 'signUp' ? 'newPassword' : 'password'}
              returnKeyType="done"
              onSubmitEditing={() => void handleSubmit()}
            />
          ) : null}

          <SchoolButton
            label={
              mode === 'signUp'
                ? signupType === 'teacher'
                  ? 'إرسال طلب حساب معلم'
                  : 'إنشاء حساب طالب'
                : mode === 'reset'
                  ? 'إرسال رابط الاستعادة'
                  : 'تسجيل الدخول'
            }
            onPress={() => void handleSubmit()}
            loading={submitting}
            disabled={!supabaseConfigurationReady || loading || (mode === 'signUp' && !institutionType)}
          />

          <View style={styles.links}>
            {mode === 'signIn' ? (
              <>
                <Pressable onPress={() => { setNotice(''); setSignupType('student'); setMode('signUp'); }}>
                  <Text style={styles.linkText}>إنشاء حساب جديد</Text>
                </Pressable>
                <Pressable onPress={() => { setNotice(''); setMode('reset'); }}>
                  <Text style={styles.linkText}>نسيت كلمة المرور؟</Text>
                </Pressable>
              </>
            ) : (
              <Pressable onPress={() => { setNotice(''); setMode('signIn'); setInstitutionType(null); }}>
                <Text style={styles.linkText}>العودة إلى تسجيل الدخول</Text>
              </Pressable>
            )}
          </View>
        </View>

        <View style={styles.teacherNote}>
          <Text style={styles.teacherNoteTitle}>حسابات المعلمين</Text>
          <Text style={styles.teacherNoteText}>
            طلبات المعلمين وطلبات الانضمام من المدارس الأخرى تراجعها إدارة التطبيق قبل تفعيل
            الصلاحيات.
          </Text>
        </View>
        <Text style={styles.footer}>البيانات محمية بسياسات الوصول في قاعدة البيانات.</Text>
      </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function OrganizationOption({
  title,
  description,
  onPress,
}: {
  title: string;
  description: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.organizationOption}>
      <Text style={styles.organizationOptionTitle}>{title}</Text>
      <Text style={styles.organizationOptionDescription}>{description}</Text>
    </Pressable>
  );
}

function SignupTypeOption({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.signupTypeOption, selected && styles.signupTypeOptionSelected]}>
      <Text style={[styles.signupTypeText, selected && styles.signupTypeTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: schoolColors.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingBottom: 16,
  },
  content: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingVertical: 28,
  },
  centered: {
    justifyContent: 'center',
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingVertical: 28,
  },
  centeredScrollContent: {
    flexGrow: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    marginBottom: 38,
  },
  brandLogo: {
    width: 260,
    height: 111,
  },
  brand: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 20,
    textAlign: 'right',
  },
  kicker: {
    color: schoolColors.accent,
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    textAlign: 'right',
  },
  title: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 29,
    textAlign: 'right',
    marginTop: 6,
  },
  subtitle: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 22,
    textAlign: 'right',
    marginTop: 7,
    marginBottom: 20,
  },
  form: {
    marginTop: 7,
  },
  links: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 15,
  },
  signupTypeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  signupTypeOption: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 11,
    backgroundColor: '#ffffff',
  },
  signupTypeOptionSelected: {
    borderColor: schoolColors.accent,
    backgroundColor: schoolColors.blueTint,
  },
  signupTypeText: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.medium,
    fontSize: 10,
  },
  signupTypeTextSelected: {
    color: schoolColors.primary,
    fontFamily: Fonts.semiBold,
  },
  organizationChoices: {
    gap: 10,
    marginBottom: 14,
  },
  choiceTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    textAlign: 'right',
    marginBottom: 3,
  },
  organizationOption: {
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    padding: 13,
  },
  organizationOptionTitle: {
    color: schoolColors.primary,
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    textAlign: 'right',
  },
  organizationOptionDescription: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 10,
    lineHeight: 17,
    textAlign: 'right',
    marginTop: 3,
  },
  changeChoice: {
    color: schoolColors.accent,
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    textAlign: 'right',
    marginBottom: 10,
  },
  externalIntro: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'right',
    marginBottom: 12,
  },
  linkText: {
    color: schoolColors.accent,
    fontFamily: Fonts.semiBold,
    fontSize: 11,
  },
  teacherNote: {
    borderRadius: 14,
    backgroundColor: schoolColors.blueTint,
    padding: 14,
    marginTop: 25,
  },
  teacherNoteTitle: {
    color: schoolColors.primary,
    fontFamily: Fonts.bold,
    fontSize: 12,
    textAlign: 'right',
  },
  teacherNoteText: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 10,
    lineHeight: 18,
    textAlign: 'right',
    marginTop: 4,
  },
  footer: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    textAlign: 'center',
    marginTop: 19,
  },
  loading: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 10,
  },
});
