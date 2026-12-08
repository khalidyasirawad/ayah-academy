import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import type { PropsWithChildren } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';

const colors = Colors.light;

export function SchoolScreen({ children }: PropsWithChildren) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.content}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function SchoolHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.header}>
      <Text style={styles.headerTitle}>{title}</Text>
      {subtitle ? <Text style={styles.headerSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function Panel({ children, style }: PropsWithChildren<{ style?: object }>) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function SchoolButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondaryButton,
        (disabled || loading) && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
      ]}>
      {loading ? (
        <ActivityIndicator color={secondary ? colors.primary : '#ffffff'} />
      ) : (
        <Text style={[styles.buttonText, secondary && styles.secondaryButtonText]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function SchoolField({
  label,
  error,
  multiline = false,
  ...props
}: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...props}
        multiline={multiline}
        placeholderTextColor={colors.textSecondary}
        style={[styles.input, multiline && styles.multiline, props.style]}
        textAlign="right"
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function Notice({
  message,
  kind = 'error',
}: {
  message: string;
  kind?: 'error' | 'success' | 'info';
}) {
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.notice,
        kind === 'success' && styles.successNotice,
        kind === 'info' && styles.infoNotice,
      ]}>
      <Text
        style={[
          styles.noticeText,
          kind === 'success' && styles.successText,
          kind === 'info' && styles.infoText,
        ]}>
        {message}
      </Text>
    </View>
  );
}

export function LoadingState({ label = 'جارٍ التحميل…' }: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.accent} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

export const schoolColors = colors;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 36,
  },
  content: {
    width: '100%',
    maxWidth: 700,
  },
  header: {
    marginBottom: 18,
  },
  headerTitle: {
    color: colors.text,
    fontFamily: Fonts.bold,
    fontSize: 24,
    textAlign: 'right',
  },
  headerSubtitle: {
    color: colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'right',
    marginTop: 5,
  },
  panel: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#ffffff',
    padding: 15,
    marginBottom: 12,
  },
  button: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.blueTint,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  buttonPressed: {
    opacity: 0.78,
  },
  buttonText: {
    color: '#ffffff',
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    textAlign: 'center',
  },
  secondaryButtonText: {
    color: colors.primary,
  },
  fieldGroup: {
    marginBottom: 13,
  },
  fieldLabel: {
    color: colors.text,
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    textAlign: 'right',
    marginBottom: 6,
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
    color: colors.text,
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: Fonts.regular,
    fontSize: 13,
    textAlign: 'right',
  },
  multiline: {
    minHeight: 92,
    textAlignVertical: 'top',
  },
  fieldError: {
    color: '#A92C38',
    fontFamily: Fonts.regular,
    fontSize: 10,
    textAlign: 'right',
    marginTop: 4,
  },
  notice: {
    borderRadius: 11,
    backgroundColor: '#FCEBED',
    padding: 12,
    marginBottom: 13,
  },
  noticeText: {
    color: '#8E2430',
    fontFamily: Fonts.medium,
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'right',
  },
  successNotice: {
    backgroundColor: '#E8F5EE',
  },
  successText: {
    color: '#24663C',
  },
  infoNotice: {
    backgroundColor: colors.blueTint,
  },
  infoText: {
    color: colors.primary,
  },
  loading: {
    minHeight: 180,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  loadingText: {
    color: colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 12,
  },
});
