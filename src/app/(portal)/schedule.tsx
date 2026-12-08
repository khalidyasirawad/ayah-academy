import { useCallback, useEffect, useMemo, useState } from 'react';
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
import type { ClassScheduleEntry, TeacherDirectoryEntry } from '@/lib/database.types';
import { loadTeachers } from '@/lib/school-data';
import { errorMessage, requireSupabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

const weekdays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export default function ScheduleScreen() {
  const { profile } = useAuth();
  const [entries, setEntries] = useState<ClassScheduleEntry[]>([]);
  const [teachers, setTeachers] = useState<TeacherDirectoryEntry[]>([]);
  const [selectedGrade, setSelectedGrade] = useState('');
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [deleteCandidate, setDeleteCandidate] = useState<ClassScheduleEntry | null>(null);
  const [gradeLevel, setGradeLevel] = useState('');
  const [weekday, setWeekday] = useState(0);
  const [subject, setSubject] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [room, setRoom] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const isTeacher = profile?.role === 'teacher' || profile?.role === 'admin';

  const refresh = useCallback(async () => {
    setError('');
    try {
      const client = requireSupabase();
      const [scheduleResult, teacherRows] = await Promise.all([
        client
          .from('class_schedule_entries')
          .select('*')
          .order('weekday')
          .order('starts_at'),
        isTeacher ? loadTeachers() : Promise.resolve([]),
      ]);
      if (scheduleResult.error) throw scheduleResult.error;
      setEntries(scheduleResult.data);
      setTeachers(teacherRows);
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [isTeacher]);

  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  const grades = useMemo(
    () => [...new Set(entries.map((entry) => entry.grade_level))].sort((a, b) => a.localeCompare(b)),
    [entries],
  );
  const visibleEntries = useMemo(
    () =>
      entries.filter(
        (entry) =>
          (isTeacher || Boolean(selectedGrade)) &&
          (!selectedGrade || entry.grade_level === selectedGrade) &&
          (selectedDay === null || entry.weekday === selectedDay),
      ),
    [entries, isTeacher, selectedDay, selectedGrade],
  );
  const otherTeachers = teachers.filter((teacher) => teacher.id !== profile?.id);

  function resetForm() {
    setShowForm(false);
    setEditingId('');
    setGradeLevel('');
    setWeekday(0);
    setSubject('');
    setStartsAt('');
    setEndsAt('');
    setTeacherId(profile?.role === 'teacher' ? profile.id : '');
    setRoom('');
  }

  function startNewEntry() {
    resetForm();
    setShowForm(true);
  }

  function startEditing(entry: ClassScheduleEntry) {
    setEditingId(entry.id);
    setGradeLevel(entry.grade_level);
    setWeekday(entry.weekday);
    setSubject(entry.subject);
    setStartsAt(entry.starts_at.slice(0, 5));
    setEndsAt(entry.ends_at.slice(0, 5));
    setTeacherId(entry.teacher_id ?? '');
    setRoom(entry.room);
    setDeleteCandidate(null);
    setShowForm(true);
  }

  async function saveEntry() {
    setError('');
    setNotice('');
    if (!profile || !isTeacher) return;
    if (!gradeLevel.trim() || !subject.trim()) {
      setError('أدخل الصف أو الفصل والمادة.');
      return;
    }
    if (!timePattern.test(startsAt) || !timePattern.test(endsAt) || startsAt >= endsAt) {
      setError('أدخل وقتاً صحيحاً بصيغة 08:30، واجعل وقت النهاية بعد البداية.');
      return;
    }

    setSaving(true);
    try {
      const client = requireSupabase();
      const scheduleData = {
        grade_level: gradeLevel.trim(),
        weekday,
        starts_at: `${startsAt}:00`,
        ends_at: `${endsAt}:00`,
        subject: subject.trim(),
        teacher_id: teacherId || null,
        room: room.trim(),
        is_published: true,
      };
      const result = editingId
        ? await client
            .from('class_schedule_entries')
            .update(scheduleData)
            .eq('id', editingId)
        : await client
            .from('class_schedule_entries')
            .insert({ ...scheduleData, created_by: profile.id });
      if (result.error) throw result.error;
      setNotice(editingId ? 'تم تحديث الحصة في الجدول.' : 'تمت إضافة الحصة إلى الجدول.');
      setSelectedGrade(gradeLevel.trim());
      resetForm();
      await refresh();
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function deleteEntry() {
    if (!deleteCandidate) return;
    setDeleting(true);
    setError('');
    try {
      const { error: deleteError } = await requireSupabase()
        .from('class_schedule_entries')
        .delete()
        .eq('id', deleteCandidate.id);
      if (deleteError) throw deleteError;
      setEntries((current) => current.filter((entry) => entry.id !== deleteCandidate.id));
      setDeleteCandidate(null);
      setNotice('تم حذف الحصة من الجدول.');
    } catch (deleteError) {
      setError(errorMessage(deleteError));
    } finally {
      setDeleting(false);
    }
  }

  function teacherName(id: string | null) {
    if (!id) return 'لم يُحدد المعلم';
    if (id === profile?.id) return profile.full_name;
    return teachers.find((teacher) => teacher.id === id)?.full_name ?? 'معلم';
  }

  return (
    <SchoolScreen>
      <SchoolHeader
        title={isTeacher ? 'إدارة الجدول الدراسي' : 'الجدول الدراسي'}
        subtitle={
          isTeacher
            ? 'أضف الحصص وعدّل جداول الصفوف أو احذفها. تظهر الحصص المنشورة للطلاب.'
            : 'اختر الصف لعرض حصصه ومواعيد المواد.'
        }
      />
      {error ? <Notice message={error} /> : null}
      {notice ? <Notice message={notice} kind="success" /> : null}

      {isTeacher ? (
        <SchoolButton
          label={showForm ? 'إغلاق النموذج' : 'إضافة حصة إلى الجدول'}
          onPress={() => (showForm ? resetForm() : startNewEntry())}
          secondary={!showForm}
        />
      ) : null}

      {showForm && isTeacher ? (
        <Panel style={styles.formPanel}>
          <Text style={styles.formTitle}>{editingId ? 'تعديل الحصة' : 'إضافة حصة'}</Text>
          <SchoolField
            label="الصف أو الفصل"
            placeholder="مثال: الشهادة السودانية"
            value={gradeLevel}
            onChangeText={setGradeLevel}
            maxLength={80}
          />
          <Text style={styles.label}>اليوم</Text>
          <View style={styles.chips}>
            {weekdays.map((day, index) => (
              <ChoiceChip
                key={day}
                label={day}
                selected={weekday === index}
                onPress={() => setWeekday(index)}
              />
            ))}
          </View>
          <SchoolField
            label="المادة"
            placeholder="مثال: الفيزياء"
            value={subject}
            onChangeText={setSubject}
            maxLength={120}
          />
          <View style={styles.timeRow}>
            <View style={styles.timeField}>
              <SchoolField
                label="من (ساعة ٢٤)"
                placeholder="08:00"
                value={startsAt}
                onChangeText={setStartsAt}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                textAlign="left"
              />
            </View>
            <View style={styles.timeField}>
              <SchoolField
                label="إلى (ساعة ٢٤)"
                placeholder="09:00"
                value={endsAt}
                onChangeText={setEndsAt}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                textAlign="left"
              />
            </View>
          </View>
          <Text style={styles.label}>المعلم المسؤول</Text>
          <View style={styles.chips}>
            <ChoiceChip
              label="بدون تحديد"
              selected={!teacherId}
              onPress={() => setTeacherId('')}
            />
            {profile?.role === 'teacher' ? (
              <ChoiceChip
                label="أنا"
                selected={teacherId === profile.id}
                onPress={() => setTeacherId(profile.id)}
              />
            ) : null}
            {otherTeachers.map((teacher) => (
              <ChoiceChip
                key={teacher.id}
                label={teacher.full_name}
                selected={teacherId === teacher.id}
                onPress={() => setTeacherId(teacher.id)}
              />
            ))}
          </View>
          <SchoolField
            label="القاعة (اختياري)"
            placeholder="مثال: القاعة ٢"
            value={room}
            onChangeText={setRoom}
            maxLength={80}
          />
          <SchoolButton
            label={editingId ? 'حفظ التعديلات' : 'نشر الحصة للطلاب'}
            onPress={() => void saveEntry()}
            loading={saving}
          />
        </Panel>
      ) : null}

      {grades.length > 0 ? (
        <>
          <Text style={styles.label}>الصف</Text>
          <View style={styles.chips}>
            <ChoiceChip
              label="كل الصفوف"
              selected={!selectedGrade}
              onPress={() => setSelectedGrade('')}
            />
            {grades.map((grade) => (
              <ChoiceChip
                key={grade}
                label={grade}
                selected={selectedGrade === grade}
                onPress={() => setSelectedGrade(grade)}
              />
            ))}
          </View>
        </>
      ) : null}

      <View style={styles.days}>
        <ChoiceChip
          label="كل الأيام"
          selected={selectedDay === null}
          onPress={() => setSelectedDay(null)}
        />
        {weekdays.map((day, index) => (
          <ChoiceChip
            key={day}
            label={day}
            selected={selectedDay === index}
            onPress={() => setSelectedDay(index)}
          />
        ))}
      </View>

      {loading ? <LoadingState label="جارٍ تحميل الجدول…" /> : null}
      {!loading && entries.length === 0 ? (
        <Panel>
          <Text style={styles.emptyTitle}>لم يُضف جدول دراسي بعد</Text>
          <Text style={styles.emptyText}>
            {isTeacher
              ? 'استخدم زر الإضافة لإنشاء الجدول الذي سيظهر للطلاب.'
              : grades.length
                ? 'اختر الصف أعلاه لعرض مواعيد حصصه.'
                : 'ستظهر هنا مواعيد الحصص بمجرد أن ينشرها المعلمون.'}
          </Text>
        </Panel>
      ) : null}
      {!loading && entries.length > 0 && visibleEntries.length === 0 ? (
        <Panel>
          <Text style={styles.emptyText}>
            {!isTeacher && !selectedGrade
              ? 'اختر الصف أعلاه لعرض مواعيد حصصه.'
              : 'لا توجد حصص مطابقة للصف أو اليوم المحدد.'}
          </Text>
        </Panel>
      ) : null}

      {visibleEntries.map((entry) => (
        <Panel key={entry.id} style={styles.entryPanel}>
          <View style={styles.entryTop}>
            <Text style={styles.time}>{formatTime(entry.starts_at)} – {formatTime(entry.ends_at)}</Text>
            <View style={styles.entryInfo}>
              <Text style={styles.subject}>{entry.subject}</Text>
              <Text style={styles.grade}>{entry.grade_level} · {weekdays[entry.weekday]}</Text>
            </View>
          </View>
          <Text style={styles.details}>
            {teacherName(entry.teacher_id)}{entry.room ? ` · ${entry.room}` : ''}
          </Text>
          {isTeacher ? (
            <View style={styles.entryActions}>
              <Pressable onPress={() => startEditing(entry)} style={styles.actionButton}>
                <Text style={styles.editText}>تعديل</Text>
              </Pressable>
              <Pressable
                onPress={() => setDeleteCandidate(entry)}
                disabled={deleting}
                style={styles.actionButton}>
                <Text style={styles.deleteText}>حذف</Text>
              </Pressable>
            </View>
          ) : null}
        </Panel>
      ))}

      {deleteCandidate ? (
        <Panel style={styles.confirmPanel}>
          <Text style={styles.formTitle}>تأكيد حذف الحصة</Text>
          <Text style={styles.emptyText}>
            حذف حصة {deleteCandidate.subject} للصف {deleteCandidate.grade_level}؟
          </Text>
          <View style={styles.confirmActions}>
            <View style={styles.confirmButton}>
              <SchoolButton
                label="تأكيد الحذف"
                onPress={() => void deleteEntry()}
                loading={deleting}
              />
            </View>
            <View style={styles.confirmButton}>
              <SchoolButton
                label="إلغاء"
                onPress={() => setDeleteCandidate(null)}
                disabled={deleting}
                secondary
              />
            </View>
          </View>
        </Panel>
      ) : null}
    </SchoolScreen>
  );
}

function ChoiceChip({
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

function formatTime(value: string) {
  return value.slice(0, 5);
}

const styles = StyleSheet.create({
  formPanel: {
    marginTop: 12,
  },
  formTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 13,
    textAlign: 'right',
    marginBottom: 12,
  },
  label: {
    color: schoolColors.text,
    fontFamily: Fonts.semiBold,
    fontSize: 10,
    textAlign: 'right',
    marginBottom: 7,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: 6,
    marginBottom: 13,
  },
  days: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: 6,
    marginTop: 12,
    marginBottom: 10,
  },
  chip: {
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 15,
    backgroundColor: '#ffffff',
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  selectedChip: {
    backgroundColor: schoolColors.primary,
    borderColor: schoolColors.primary,
  },
  chipText: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.medium,
    fontSize: 9,
  },
  selectedChipText: {
    color: '#ffffff',
  },
  timeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  timeField: {
    flex: 1,
  },
  entryPanel: {
    padding: 13,
  },
  entryTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  entryInfo: {
    flex: 1,
  },
  time: {
    color: schoolColors.accent,
    fontFamily: Fonts.bold,
    fontSize: 11,
  },
  subject: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 13,
    textAlign: 'right',
  },
  grade: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    textAlign: 'right',
    marginTop: 3,
  },
  details: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    textAlign: 'right',
    marginTop: 9,
  },
  entryActions: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: 8,
    marginTop: 10,
  },
  actionButton: {
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  editText: {
    color: schoolColors.primary,
    fontFamily: Fonts.semiBold,
    fontSize: 9,
  },
  deleteText: {
    color: '#A92C38',
    fontFamily: Fonts.semiBold,
    fontSize: 9,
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
  },
  confirmPanel: {
    borderColor: '#E8C6C9',
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  confirmButton: {
    flex: 1,
  },
});
