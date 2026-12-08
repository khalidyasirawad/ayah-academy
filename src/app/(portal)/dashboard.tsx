import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PostCard } from '@/components/post-card';
import { LoadingState, Notice, Panel, SchoolHeader, SchoolScreen, schoolColors } from '@/components/school-ui';
import { Fonts } from '@/constants/theme';
import { errorMessage } from '@/lib/supabase';
import { loadLessons, loadPublishedPosts } from '@/lib/school-data';
import type { FeedPost } from '@/lib/school-data';
import { useAuth } from '@/providers/auth-provider';

export default function HomeScreen() {
  const { profile } = useAuth();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [lessonCount, setLessonCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      const [nextPosts, lessons] = await Promise.all([loadPublishedPosts(), loadLessons()]);
      setPosts(nextPosts);
      setLessonCount(lessons.length);
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  return (
    <SchoolScreen>
      <SchoolHeader
        title={`${profile?.role === 'teacher' ? 'أهلاً بالمعلم' : 'أهلاً'}، ${profile?.full_name ?? 'بك'}`}
        subtitle={
          profile?.role === 'teacher'
            ? 'تابع محتوى المدرسة وتواصل مع الطلاب من مساحة واحدة.'
            : 'هنا تجد أخبار المدرسة ومحتوى معلميك.'
        }
      />
      <Panel style={styles.welcomePanel}>
        <Text style={styles.welcomeKicker}>مساحة آية التعليمية</Text>
        <Text style={styles.welcomeTitle}>خطوة صغيرة كل يوم تصنع فرقاً كبيراً.</Text>
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{lessonCount === null ? '—' : lessonCount}</Text>
            <Text style={styles.statLabel}>درس منشور</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <Text style={styles.statValue}>{posts.length}</Text>
            <Text style={styles.statLabel}>منشور مدرسي</Text>
          </View>
        </View>
      </Panel>

      <View style={styles.feedHeader}>
        <View>
          <Text style={styles.sectionTitle}>آخر المستجدات</Text>
          <Text style={styles.sectionSubtitle}>محتوى معتمد من معلمي المدرسة</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="تحديث الأخبار"
          disabled={loading}
          onPress={() => void refresh()}
          style={styles.refreshButton}>
          <Text style={styles.feedIcon}>{loading ? '…' : '↻'}</Text>
        </Pressable>
      </View>

      {error ? <Notice message={error} /> : null}
      {loading ? (
        <LoadingState label="جارٍ تحميل محتوى المدرسة…" />
      ) : posts.length ? (
        posts.map((item) => <PostCard key={item.post.id} item={item} />)
      ) : (
        <Panel>
          <Text style={styles.emptyTitle}>لا توجد منشورات بعد</Text>
          <Text style={styles.emptyBody}>
            ستظهر هنا أخبار المدرسة والدروس المصوّرة التي ينشرها المعلمون.
          </Text>
        </Panel>
      )}
    </SchoolScreen>
  );
}

const styles = StyleSheet.create({
  welcomePanel: {
    backgroundColor: schoolColors.primary,
    borderColor: schoolColors.primary,
    padding: 18,
  },
  welcomeKicker: {
    color: schoolColors.lime,
    fontFamily: Fonts.medium,
    fontSize: 10,
    textAlign: 'right',
  },
  welcomeTitle: {
    color: '#ffffff',
    fontFamily: Fonts.bold,
    fontSize: 18,
    lineHeight: 28,
    textAlign: 'right',
    marginTop: 7,
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
    gap: 16,
    marginTop: 17,
  },
  stat: {
    minWidth: 75,
  },
  statValue: {
    color: '#ffffff',
    fontFamily: Fonts.bold,
    fontSize: 18,
    textAlign: 'right',
  },
  statLabel: {
    color: '#D9E8F7',
    fontFamily: Fonts.regular,
    fontSize: 9,
    textAlign: 'right',
  },
  statDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#ffffff45',
  },
  feedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 13,
    marginBottom: 10,
  },
  sectionTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 16,
    textAlign: 'right',
  },
  sectionSubtitle: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    textAlign: 'right',
    marginTop: 2,
  },
  feedIcon: {
    color: schoolColors.accent,
    fontSize: 23,
  },
  emptyTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    textAlign: 'right',
  },
  emptyBody: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 10,
    lineHeight: 18,
    textAlign: 'right',
    marginTop: 4,
  },
  refreshButton: {
    padding: 6,
  },
});
