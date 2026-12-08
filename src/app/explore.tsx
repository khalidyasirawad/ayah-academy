import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { roadmap, standards } from '@/constants/school-content';
import { Colors, Fonts } from '@/constants/theme';

const colors = Colors.light;

export default function ExploreScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <View style={styles.brandRow}>
            <View style={styles.brandMark}>
              <Text style={styles.brandStar}>✦</Text>
            </View>
            <View style={styles.brandCopy}>
              <Text style={styles.brandName}>أكاديمية آية</Text>
              <Text style={styles.brandSub}>معاييرنا وخطتنا</Text>
            </View>
          </View>

          <Text style={styles.kicker}>التزامنا تجاه كل طالب</Text>
          <Text style={styles.title}>معايير ترشدنا كل يوم</Text>
          <Text style={styles.intro}>
            إطار مبدئي يوضح كيف نطمح إلى دعم التعلّم والرفاه والانتماء، ويحتاج إلى مواءمة مع متطلبات
            الجهة التعليمية المحلية.
          </Text>

          <View style={styles.standards}>
            {standards.map((standard) => (
              <View key={standard.number} style={styles.standardCard}>
                <View style={styles.standardNumber}>
                  <Text style={styles.standardNumberText}>{standard.number}</Text>
                </View>
                <View style={styles.standardCopy}>
                  <Text style={styles.standardTitle}>{standard.title}</Text>
                  <Text style={styles.standardDescription}>{standard.description}</Text>
                </View>
              </View>
            ))}
          </View>

          <View style={styles.roadmapCard}>
            <Text style={styles.roadmapTitle}>من الموقع إلى المنصة التعليمية</Text>
            <Text style={styles.roadmapIntro}>مراحل مقترحة لبناء تجربة متكاملة وآمنة.</Text>
            {roadmap.map((phase) => (
              <View key={phase.number} style={styles.phase}>
                <View style={styles.phaseNumber}>
                  <Text style={styles.phaseNumberText}>{phase.number}</Text>
                </View>
                <View style={styles.phaseCopy}>
                  <Text style={styles.phaseTitle}>{phase.title}</Text>
                  <Text style={styles.phaseDescription}>{phase.description}</Text>
                </View>
              </View>
            ))}
          </View>

          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>تنويه حول الاعتماد والمتطلبات</Text>
            <Text style={styles.noticeBody}>
              هذه المعايير نقطة انطلاق وليست اعتماداً أو إقراراً بالامتثال. يجب على المدرسة التحقق من
              المناهج وسياسات حماية الطفل والخصوصية والإتاحة والاعتماد وفق قوانين بلدها.
            </Text>
            <Text style={styles.noticeSources}>
              مراجع استرشادية: كوجنيا، ومعايير الدولة للأساس المشترك عند اعتمادها محلياً، وإرشادات
              الإتاحة WCAG 2.2 من منظمة W3C.
            </Text>
          </View>

          <Link href="/" asChild>
            <Pressable style={({ pressed }) => [styles.homeButton, pressed && styles.pressed]}>
              <Text style={styles.homeButtonText}>العودة إلى الرئيسية</Text>
              <Text style={styles.homeButtonArrow}>↙</Text>
            </Pressable>
          </Link>

          <Text style={styles.footer}>أكاديمية آية · نموذج تطبيق تأسيسي</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 15,
    paddingBottom: 40,
  },
  content: {
    width: '100%',
    maxWidth: 680,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 29,
  },
  brandMark: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandStar: {
    color: '#ffffff',
    fontSize: 24,
  },
  brandCopy: {
    alignItems: 'flex-start',
  },
  brandName: {
    color: colors.text,
    fontFamily: Fonts.bold,
    fontSize: 17,
  },
  brandSub: {
    color: colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 10,
  },
  kicker: {
    color: colors.accent,
    fontFamily: Fonts.bold,
    fontSize: 12,
    textAlign: 'right',
  },
  title: {
    color: colors.text,
    fontFamily: Fonts.bold,
    fontSize: 29,
    textAlign: 'right',
    marginTop: 5,
  },
  intro: {
    color: colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 22,
    textAlign: 'right',
    marginTop: 8,
    marginBottom: 19,
  },
  standards: {
    gap: 9,
  },
  standardCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    borderRadius: 15,
    backgroundColor: colors.surface,
    padding: 14,
  },
  standardNumber: {
    width: 29,
    height: 29,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.blueTint,
  },
  standardNumberText: {
    color: colors.primary,
    fontFamily: Fonts.bold,
    fontSize: 10,
  },
  standardCopy: {
    flex: 1,
  },
  standardTitle: {
    color: colors.text,
    fontFamily: Fonts.bold,
    fontSize: 13,
    textAlign: 'right',
  },
  standardDescription: {
    color: colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 10,
    lineHeight: 18,
    textAlign: 'right',
    marginTop: 4,
  },
  roadmapCard: {
    borderRadius: 18,
    backgroundColor: colors.primary,
    padding: 17,
    marginTop: 23,
  },
  roadmapTitle: {
    color: '#ffffff',
    fontFamily: Fonts.bold,
    fontSize: 17,
    textAlign: 'right',
  },
  roadmapIntro: {
    color: '#d8e6f4',
    fontFamily: Fonts.regular,
    fontSize: 10,
    textAlign: 'right',
    marginTop: 4,
    marginBottom: 10,
  },
  phase: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#ffffff38',
    paddingVertical: 11,
  },
  phaseNumber: {
    width: 25,
    height: 25,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: '#ffffff22',
  },
  phaseNumberText: {
    color: colors.lime,
    fontFamily: Fonts.bold,
    fontSize: 9,
  },
  phaseCopy: {
    flex: 1,
  },
  phaseTitle: {
    color: '#ffffff',
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    textAlign: 'right',
  },
  phaseDescription: {
    color: '#d8e6f4',
    fontFamily: Fonts.regular,
    fontSize: 9,
    lineHeight: 16,
    textAlign: 'right',
    marginTop: 3,
  },
  notice: {
    borderRadius: 15,
    backgroundColor: colors.blueTint,
    padding: 15,
    marginTop: 17,
  },
  noticeTitle: {
    color: colors.primary,
    fontFamily: Fonts.bold,
    fontSize: 12,
    textAlign: 'right',
  },
  noticeBody: {
    color: colors.text,
    fontFamily: Fonts.regular,
    fontSize: 10,
    lineHeight: 18,
    textAlign: 'right',
    marginTop: 5,
  },
  noticeSources: {
    color: colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    lineHeight: 16,
    textAlign: 'right',
    marginTop: 8,
  },
  homeButton: {
    minHeight: 46,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    borderRadius: 13,
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    marginTop: 19,
  },
  homeButtonText: {
    color: '#ffffff',
    fontFamily: Fonts.semiBold,
    fontSize: 12,
  },
  homeButtonArrow: {
    color: '#ffffff',
    fontSize: 16,
  },
  pressed: {
    opacity: 0.78,
  },
  footer: {
    color: colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    textAlign: 'center',
    marginTop: 19,
  },
});
