import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PostCard } from '@/components/post-card';
import { LoadingState, Notice, Panel, SchoolHeader, SchoolScreen, schoolColors } from '@/components/school-ui';
import { Fonts } from '@/constants/theme';
import type { Lesson, Subject } from '@/lib/database.types';
import { loadLessons, loadPublishedPosts, loadSubjects } from '@/lib/school-data';
import type { FeedPost } from '@/lib/school-data';
import { errorMessage } from '@/lib/supabase';

export default function VideosScreen() {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedLesson, setSelectedLesson] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      const [nextPosts, nextSubjects, nextLessons] = await Promise.all([
        loadPublishedPosts(),
        loadSubjects(),
        loadLessons(),
      ]);
      setPosts(nextPosts.filter((item) => item.post.post_type === 'video'));
      setSubjects(nextSubjects);
      setLessons(nextLessons);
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

  const visibleLessons = useMemo(
    () => lessons.filter((lesson) => !selectedSubject || lesson.subject_id === selectedSubject),
    [lessons, selectedSubject],
  );
  const filteredPosts = posts.filter(
    (item) =>
      (!selectedSubject || item.post.subject_id === selectedSubject) &&
      (!selectedLesson || item.post.lesson_id === selectedLesson),
  );

  function chooseSubject(subjectId: string) {
    setSelectedSubject(subjectId);
    setSelectedLesson('');
  }

  return (
    <SchoolScreen>
      <SchoolHeader
        title="مكتبة الفيديو"
        subtitle="اختر المادة أو الدرس للوصول إلى الشروحات التي نشرها المعلمون."
      />
      <Text style={styles.filterTitle}>المادة</Text>
      <View style={styles.chips}>
        <FilterChip label="كل المواد" selected={!selectedSubject} onPress={() => chooseSubject('')} />
        {subjects.map((subject) => (
          <FilterChip
            key={subject.id}
            label={subject.name}
            selected={selectedSubject === subject.id}
            onPress={() => chooseSubject(subject.id)}
          />
        ))}
      </View>

      <Text style={styles.filterTitle}>الدرس</Text>
      <View style={styles.chips}>
        <FilterChip
          label="كل الدروس"
          selected={!selectedLesson}
          onPress={() => setSelectedLesson('')}
        />
        {visibleLessons.map((lesson) => (
          <FilterChip
            key={lesson.id}
            label={lesson.title}
            selected={selectedLesson === lesson.id}
            onPress={() => setSelectedLesson(lesson.id)}
          />
        ))}
      </View>

      {error ? <Notice message={error} /> : null}
      {loading ? <LoadingState label="جارٍ تحميل مكتبة الفيديو…" /> : null}
      {!loading && filteredPosts.length === 0 ? (
        <Panel>
          <Text style={styles.emptyTitle}>لا توجد فيديوهات مطابقة</Text>
          <Text style={styles.emptyText}>
            {posts.length
              ? 'جرّب تغيير المادة أو الدرس المحدد.'
              : 'ستظهر هنا شروحات المعلمين المصوّرة بعد نشرها من بوابة المعلم.'}
          </Text>
        </Panel>
      ) : null}
      {filteredPosts.map((item) => (
        <PostCard key={item.post.id} item={item} />
      ))}
    </SchoolScreen>
  );
}

function FilterChip({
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
      style={[styles.chip, selected && styles.selectedChip]}>
      <Text style={[styles.chipText, selected && styles.selectedChipText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filterTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    textAlign: 'right',
    marginBottom: 7,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: 7,
    marginBottom: 13,
  },
  chip: {
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  selectedChip: {
    borderColor: schoolColors.primary,
    backgroundColor: schoolColors.primary,
  },
  chipText: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.medium,
    fontSize: 9,
  },
  selectedChipText: {
    color: '#ffffff',
  },
  emptyTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    textAlign: 'right',
  },
  emptyText: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 10,
    lineHeight: 18,
    textAlign: 'right',
    marginTop: 4,
  },
});
