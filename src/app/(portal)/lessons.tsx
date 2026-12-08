import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  LoadingState,
  Notice,
  Panel,
  SchoolButton,
  SchoolField,
  SchoolHeader,
  SchoolScreen,
  schoolColors,
} from '@/components/school-ui';
import { Fonts } from '@/constants/theme';
import type { Lesson, LessonProgress, Subject } from '@/lib/database.types';
import { loadLessons, loadProgress, loadSubjects } from '@/lib/school-data';
import { errorMessage, requireSupabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

type DeleteTarget = { kind: 'subject' | 'lesson'; id: string; label: string };

export default function LessonsScreen() {
  const { profile } = useAuth();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [progress, setProgress] = useState<LessonProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isSavingContent, setIsSavingContent] = useState(false);
  const [showSubjectForm, setShowSubjectForm] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [subjectGrade, setSubjectGrade] = useState('');
  const [curriculumYear, setCurriculumYear] = useState('');
  const [showLessonForm, setShowLessonForm] = useState(false);
  const [editingLessonId, setEditingLessonId] = useState('');
  const [lessonSubjectId, setLessonSubjectId] = useState('');
  const [lessonTerm, setLessonTerm] = useState('1');
  const [unitTitle, setUnitTitle] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonDescription, setLessonDescription] = useState('');
  const [lessonOrder, setLessonOrder] = useState('1');
  const [lessonDuration, setLessonDuration] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const isTeacher = profile?.role === 'teacher' || profile?.role === 'admin';

  const refresh = useCallback(async () => {
    setError('');
    try {
      const [nextSubjects, nextLessons, nextProgress] = await Promise.all([
        loadSubjects(),
        loadLessons(),
        profile?.role === 'student' ? loadProgress(profile.id) : Promise.resolve([]),
      ]);
      setSubjects(nextSubjects);
      setLessons(nextLessons);
      setProgress(nextProgress);
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  async function setLessonStatus(lessonId: string, status: LessonProgress['status']) {
    if (!profile || profile.role !== 'student') return;
    setSavingId(lessonId);
    setError('');
    try {
      const { error: saveError } = await requireSupabase().from('lesson_progress').upsert(
        { student_id: profile.id, lesson_id: lessonId, status, updated_at: new Date().toISOString() },
        { onConflict: 'student_id,lesson_id' },
      );
      if (saveError) throw saveError;
      setProgress((current) => [
        ...current.filter((entry) => entry.lesson_id !== lessonId),
        { student_id: profile.id, lesson_id: lessonId, status, updated_at: new Date().toISOString() },
      ]);
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSavingId('');
    }
  }

  function resetSubjectForm() {
    setShowSubjectForm(false);
    setEditingSubjectId('');
    setSubjectName('');
    setSubjectGrade('');
    setCurriculumYear('');
  }

  function startSubjectEdit(subject?: Subject) {
    setEditingSubjectId(subject?.id ?? '');
    setSubjectName(subject?.name ?? '');
    setSubjectGrade(subject?.grade_level ?? '');
    setCurriculumYear(subject ? String(subject.curriculum_year) : '');
    setShowSubjectForm(true);
    setShowLessonForm(false);
  }

  async function saveSubject() {
    if (!profile || !isTeacher) return;
    const year = Number(curriculumYear);
    if (subjectName.trim().length < 1 || subjectGrade.trim().length < 1) {
      setError('أدخل اسم المادة والصف.');
      return;
    }
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      setError('أدخل سنة منهج صحيحة بين ٢٠٠٠ و٢١٠٠.');
      return;
    }

    setIsSavingContent(true);
    setError('');
    setNotice('');
    try {
      const client = requireSupabase();
      const values = {
        name: subjectName.trim(),
        grade_level: subjectGrade.trim(),
        curriculum_year: year,
        is_published: true,
      };
      const result = editingSubjectId
        ? await client.from('subjects').update(values).eq('id', editingSubjectId)
        : await client.from('subjects').insert({ ...values, created_by: profile.id });
      if (result.error) throw result.error;
      setNotice(editingSubjectId ? 'تم تحديث المادة.' : 'تمت إضافة المادة.');
      resetSubjectForm();
      await refresh();
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setIsSavingContent(false);
    }
  }

  function resetLessonForm() {
    setShowLessonForm(false);
    setEditingLessonId('');
    setLessonSubjectId('');
    setLessonTerm('1');
    setUnitTitle('');
    setLessonTitle('');
    setLessonDescription('');
    setLessonOrder('1');
    setLessonDuration('');
  }

  function startLessonEdit(lesson?: Lesson, defaultSubjectId = '') {
    setEditingLessonId(lesson?.id ?? '');
    setLessonSubjectId(lesson?.subject_id ?? defaultSubjectId);
    setLessonTerm(String(lesson?.term ?? 1));
    setUnitTitle(lesson?.unit_title ?? '');
    setLessonTitle(lesson?.title ?? '');
    setLessonDescription(lesson?.description ?? '');
    setLessonOrder(String(lesson?.order_no ?? 1));
    setLessonDuration(lesson?.duration_minutes ? String(lesson.duration_minutes) : '');
    setShowLessonForm(true);
    setShowSubjectForm(false);
  }

  async function saveLesson() {
    if (!profile || !isTeacher) return;
    const term = Number(lessonTerm);
    const orderNo = Number(lessonOrder);
    const duration = lessonDuration ? Number(lessonDuration) : null;
    if (!lessonSubjectId || unitTitle.trim().length < 1 || lessonTitle.trim().length < 1) {
      setError('اختر المادة وأدخل عنوان الوحدة والدرس.');
      return;
    }
    if (!Number.isInteger(term) || term < 1 || term > 3) {
      setError('رقم الفصل الدراسي يجب أن يكون من ١ إلى ٣.');
      return;
    }
    if (!Number.isInteger(orderNo) || orderNo < 1) {
      setError('أدخل ترتيباً صحيحاً للدرس.');
      return;
    }
    if (duration !== null && (!Number.isInteger(duration) || duration < 1 || duration > 600)) {
      setError('مدة الدرس يجب أن تكون بين دقيقة و٦٠٠ دقيقة.');
      return;
    }

    setIsSavingContent(true);
    setError('');
    setNotice('');
    try {
      const client = requireSupabase();
      const values = {
        subject_id: lessonSubjectId,
        term,
        unit_title: unitTitle.trim(),
        title: lessonTitle.trim(),
        description: lessonDescription.trim(),
        order_no: orderNo,
        duration_minutes: duration,
        is_published: true,
      };
      const result = editingLessonId
        ? await client.from('lessons').update(values).eq('id', editingLessonId)
        : await client.from('lessons').insert({ ...values, created_by: profile.id });
      if (result.error) throw result.error;
      setNotice(editingLessonId ? 'تم تحديث الدرس.' : 'تمت إضافة الدرس.');
      resetLessonForm();
      await refresh();
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setIsSavingContent(false);
    }
  }

  async function deleteContent() {
    if (!deleteTarget) return;
    setIsSavingContent(true);
    setError('');
    setNotice('');
    try {
      const table = deleteTarget.kind === 'subject' ? 'subjects' : 'lessons';
      const { error: deleteError } = await requireSupabase()
        .from(table)
        .delete()
        .eq('id', deleteTarget.id);
      if (deleteError) throw deleteError;
      setNotice(
        deleteTarget.kind === 'subject'
          ? 'تم حذف المادة والدروس التابعة لها.'
          : 'تم حذف الدرس.',
      );
      setDeleteTarget(null);
      await refresh();
    } catch (deleteError) {
      setError(errorMessage(deleteError));
    } finally {
      setIsSavingContent(false);
    }
  }

  const completedCount = progress.filter((entry) => entry.status === 'completed').length;
  const progressByLesson = new Map(progress.map((entry) => [entry.lesson_id, entry.status]));

  return (
    <SchoolScreen>
      <SchoolHeader
        title="المسار الدراسي"
        subtitle={
          isTeacher
            ? 'إدارة مواد ودروس المنهج، مع متابعة المحتوى المنشور للطلاب.'
            : 'تابع منهج الشهادة السودانية حسب المواد والفصول والوحدات.'
        }
      />
      {profile?.role === 'student' ? (
        <Panel style={styles.progressPanel}>
          <Text style={styles.progressTitle}>تقدّمك في المنهج</Text>
          <Text style={styles.progressText}>
            أنجزت {completedCount} من {lessons.length} درساً منشوراً
          </Text>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: lessons.length ? `${Math.round((completedCount / lessons.length) * 100)}%` : '0%' },
              ]}
            />
          </View>
        </Panel>
      ) : null}
      {error ? <Notice message={error} /> : null}
      {notice ? <Notice message={notice} kind="success" /> : null}
      {loading ? <LoadingState label="جارٍ تحميل المواد والدروس…" /> : null}
      {isTeacher ? (
        <View style={styles.managementActions}>
          <View style={styles.managementAction}>
            <SchoolButton
              label="إضافة مادة"
              onPress={() => (showSubjectForm ? resetSubjectForm() : startSubjectEdit())}
              secondary={!showSubjectForm}
            />
          </View>
          <View style={styles.managementAction}>
            <SchoolButton
              label="إضافة درس"
              onPress={() => (showLessonForm ? resetLessonForm() : startLessonEdit())}
              secondary={!showLessonForm}
              disabled={subjects.length === 0}
            />
          </View>
        </View>
      ) : null}
      {showSubjectForm && isTeacher ? (
        <Panel style={styles.formPanel}>
          <Text style={styles.formTitle}>{editingSubjectId ? 'تعديل المادة' : 'إضافة مادة للمنهج'}</Text>
          <SchoolField
            label="اسم المادة"
            placeholder="مثال: الفيزياء"
            value={subjectName}
            onChangeText={setSubjectName}
            maxLength={120}
          />
          <SchoolField
            label="الصف"
            placeholder="مثال: الشهادة السودانية"
            value={subjectGrade}
            onChangeText={setSubjectGrade}
            maxLength={80}
          />
          <SchoolField
            label="سنة المنهج"
            placeholder="مثال: 2026"
            value={curriculumYear}
            onChangeText={setCurriculumYear}
            keyboardType="number-pad"
            maxLength={4}
          />
          <SchoolButton
            label={editingSubjectId ? 'حفظ المادة' : 'إضافة المادة'}
            onPress={() => void saveSubject()}
            loading={isSavingContent}
          />
        </Panel>
      ) : null}
      {showLessonForm && isTeacher ? (
        <Panel style={styles.formPanel}>
          <Text style={styles.formTitle}>{editingLessonId ? 'تعديل الدرس' : 'إضافة درس للمنهج'}</Text>
          <Text style={styles.formLabel}>المادة</Text>
          <View style={styles.subjectChoices}>
            {subjects.map((subject) => (
              <Pressable
                key={subject.id}
                accessibilityRole="button"
                accessibilityState={{ selected: lessonSubjectId === subject.id }}
                onPress={() => setLessonSubjectId(subject.id)}
                style={[
                  styles.subjectChoice,
                  lessonSubjectId === subject.id && styles.selectedSubjectChoice,
                ]}>
                <Text
                  style={[
                    styles.subjectChoiceText,
                    lessonSubjectId === subject.id && styles.selectedSubjectChoiceText,
                  ]}>
                  {subject.name} · {subject.grade_level}
                </Text>
              </Pressable>
            ))}
          </View>
          <SchoolField
            label="الفصل الدراسي (١–٣)"
            value={lessonTerm}
            onChangeText={setLessonTerm}
            keyboardType="number-pad"
            maxLength={1}
          />
          <SchoolField
            label="اسم الوحدة"
            placeholder="مثال: الحركة"
            value={unitTitle}
            onChangeText={setUnitTitle}
            maxLength={160}
          />
          <SchoolField
            label="عنوان الدرس"
            placeholder="مثال: السرعة والتسارع"
            value={lessonTitle}
            onChangeText={setLessonTitle}
            maxLength={180}
          />
          <SchoolField
            label="الوصف (اختياري)"
            value={lessonDescription}
            onChangeText={setLessonDescription}
            multiline
            maxLength={5000}
          />
          <View style={styles.formRow}>
            <View style={styles.formField}>
              <SchoolField
                label="ترتيب الدرس"
                value={lessonOrder}
                onChangeText={setLessonOrder}
                keyboardType="number-pad"
              />
            </View>
            <View style={styles.formField}>
              <SchoolField
                label="المدة بالدقائق (اختياري)"
                value={lessonDuration}
                onChangeText={setLessonDuration}
                keyboardType="number-pad"
                maxLength={3}
              />
            </View>
          </View>
          <SchoolButton
            label={editingLessonId ? 'حفظ الدرس' : 'إضافة الدرس'}
            onPress={() => void saveLesson()}
            loading={isSavingContent}
          />
        </Panel>
      ) : null}
      {!loading && subjects.length === 0 ? (
        <Panel>
          <Text style={styles.emptyTitle}>المنهج غير مضاف بعد</Text>
          <Text style={styles.emptyText}>
            {isTeacher
              ? 'استخدم «إضافة مادة» لبدء بناء المنهج المعتمد.'
              : 'ستظهر المواد والدروس هنا بعد أن يضيفها المعلمون. نعرض المنهج بعد اعتماده للسنة الدراسية.'}
          </Text>
        </Panel>
      ) : null}
      {subjects.map((subject) => {
        const subjectLessons = lessons.filter((lesson) => lesson.subject_id === subject.id);
        return (
          <View key={subject.id} style={styles.subjectSection}>
            <View style={styles.subjectHeading}>
              <Text style={styles.subjectCount}>{subjectLessons.length} درس</Text>
              <View style={styles.subjectTitleWrap}>
                <Text style={styles.subjectName}>{subject.name}</Text>
                <Text style={styles.subjectMeta}>
                  {subject.grade_level} · منهج {subject.curriculum_year}
                </Text>
                {isTeacher ? (
                  <View style={styles.contentActions}>
                    <ActionButton label="تعديل المادة" onPress={() => startSubjectEdit(subject)} />
                    <ActionButton
                      label="حذف المادة"
                      destructive
                      onPress={() =>
                        setDeleteTarget({ kind: 'subject', id: subject.id, label: subject.name })
                      }
                    />
                    <ActionButton
                      label="إضافة درس"
                      onPress={() => startLessonEdit(undefined, subject.id)}
                    />
                  </View>
                ) : null}
              </View>
            </View>
            {subjectLessons.map((lesson) => {
              const status = progressByLesson.get(lesson.id) ?? 'not_started';
              return (
                <Panel key={lesson.id} style={styles.lessonPanel}>
                  <View style={styles.lessonHeading}>
                    <View style={[styles.statusDot, status === 'completed' && styles.completedDot]} />
                    <View style={styles.lessonText}>
                      <Text style={styles.unitTitle}>
                        الفصل {lesson.term} · {lesson.unit_title}
                      </Text>
                      <Text style={styles.lessonTitle}>{lesson.title}</Text>
                      {lesson.description ? (
                        <Text style={styles.lessonDescription}>{lesson.description}</Text>
                      ) : null}
                      {lesson.duration_minutes ? (
                        <Text style={styles.duration}>{lesson.duration_minutes} دقيقة</Text>
                      ) : null}
                      {isTeacher ? (
                        <View style={styles.contentActions}>
                          <ActionButton
                            label="تعديل"
                            onPress={() => startLessonEdit(lesson)}
                          />
                          <ActionButton
                            label="حذف"
                            destructive
                            onPress={() =>
                              setDeleteTarget({
                                kind: 'lesson',
                                id: lesson.id,
                                label: lesson.title,
                              })
                            }
                          />
                        </View>
                      ) : null}
                    </View>
                  </View>
                  {profile?.role === 'student' ? (
                    <View style={styles.progressActions}>
                      <Pressable
                        disabled={savingId === lesson.id}
                        onPress={() => void setLessonStatus(lesson.id, 'in_progress')}
                        style={[styles.statusButton, status === 'in_progress' && styles.activeStatusButton]}>
                        <Text style={[styles.statusText, status === 'in_progress' && styles.activeStatusText]}>
                          أدرسه
                        </Text>
                      </Pressable>
                      <Pressable
                        disabled={savingId === lesson.id}
                        onPress={() => void setLessonStatus(lesson.id, 'completed')}
                        style={[styles.statusButton, status === 'completed' && styles.completedButton]}>
                        <Text style={[styles.statusText, status === 'completed' && styles.activeStatusText]}>
                          {savingId === lesson.id ? '…' : 'أُنجز'}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </Panel>
              );
            })}
            {subjectLessons.length === 0 ? (
              <Text style={styles.noLessons}>لم تُنشر دروس لهذه المادة بعد.</Text>
            ) : null}
          </View>
        );
      })}
      {deleteTarget ? (
        <Panel style={styles.deletePanel}>
          <Text style={styles.formTitle}>تأكيد الحذف</Text>
          <Text style={styles.emptyText}>
            {deleteTarget.kind === 'subject'
              ? `سيؤدي حذف مادة «${deleteTarget.label}» إلى حذف جميع دروسها وتقدم الطلاب المرتبط بها.`
              : `هل تريد حذف درس «${deleteTarget.label}»؟`}
          </Text>
          <View style={styles.managementActions}>
            <View style={styles.managementAction}>
              <SchoolButton
                label="تأكيد الحذف"
                onPress={() => void deleteContent()}
                loading={isSavingContent}
              />
            </View>
            <View style={styles.managementAction}>
              <SchoolButton
                label="إلغاء"
                onPress={() => setDeleteTarget(null)}
                disabled={isSavingContent}
                secondary
              />
            </View>
          </View>
        </Panel>
      ) : null}
    </SchoolScreen>
  );
}

function ActionButton({
  label,
  onPress,
  destructive = false,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.contentAction}>
      <Text style={[styles.contentActionText, destructive && styles.destructiveActionText]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  progressPanel: {
    backgroundColor: schoolColors.blueTint,
  },
  progressTitle: {
    color: schoolColors.primary,
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    textAlign: 'right',
  },
  progressText: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 10,
    textAlign: 'right',
    marginTop: 4,
  },
  progressTrack: {
    height: 6,
    borderRadius: 4,
    backgroundColor: '#ffffff',
    marginTop: 10,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: schoolColors.accent,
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
    marginTop: 6,
  },
  subjectSection: {
    marginTop: 12,
  },
  subjectHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 7,
  },
  subjectTitleWrap: {
    flex: 1,
  },
  subjectName: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 16,
    textAlign: 'right',
  },
  subjectMeta: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    textAlign: 'right',
    marginTop: 2,
  },
  subjectCount: {
    color: schoolColors.accent,
    fontFamily: Fonts.medium,
    fontSize: 9,
  },
  lessonPanel: {
    padding: 12,
    marginBottom: 8,
  },
  lessonHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: schoolColors.border,
    marginTop: 5,
  },
  completedDot: {
    backgroundColor: '#38A978',
  },
  lessonText: {
    flex: 1,
  },
  unitTitle: {
    color: schoolColors.accent,
    fontFamily: Fonts.medium,
    fontSize: 9,
    textAlign: 'right',
  },
  lessonTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    textAlign: 'right',
    marginTop: 4,
  },
  lessonDescription: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    lineHeight: 16,
    textAlign: 'right',
    marginTop: 3,
  },
  duration: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 8,
    textAlign: 'right',
    marginTop: 4,
  },
  progressActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 7,
    marginTop: 11,
  },
  statusButton: {
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  activeStatusButton: {
    borderColor: schoolColors.accent,
    backgroundColor: schoolColors.blueTint,
  },
  completedButton: {
    borderColor: '#38A978',
    backgroundColor: '#E8F5EE',
  },
  statusText: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.medium,
    fontSize: 9,
  },
  activeStatusText: {
    color: schoolColors.primary,
  },
  noLessons: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 10,
    textAlign: 'right',
    padding: 6,
  },
  managementActions: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  managementAction: {
    flex: 1,
  },
  formPanel: {
    marginTop: 4,
  },
  formTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 13,
    textAlign: 'right',
    marginBottom: 10,
  },
  formLabel: {
    color: schoolColors.text,
    fontFamily: Fonts.semiBold,
    fontSize: 10,
    textAlign: 'right',
    marginBottom: 7,
  },
  subjectChoices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  subjectChoice: {
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  selectedSubjectChoice: {
    borderColor: schoolColors.primary,
    backgroundColor: schoolColors.primary,
  },
  subjectChoiceText: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.medium,
    fontSize: 9,
  },
  selectedSubjectChoiceText: {
    color: '#ffffff',
  },
  formRow: {
    flexDirection: 'row',
    gap: 8,
  },
  formField: {
    flex: 1,
  },
  contentActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: 6,
    marginTop: 7,
  },
  contentAction: {
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  contentActionText: {
    color: schoolColors.primary,
    fontFamily: Fonts.medium,
    fontSize: 8,
  },
  destructiveActionText: {
    color: '#A92C38',
  },
  deletePanel: {
    borderColor: '#E8C6C9',
  },
});
