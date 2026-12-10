import { useCallback, useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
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
import type {
  Lesson,
  SchoolPost,
  Subject,
  TeacherApplication,
} from '@/lib/database.types';
import { loadLessons, loadSubjects } from '@/lib/school-data';
import { errorMessage, requireSupabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

type PostKind = 'news' | 'video';
type ExternalEnrollment = {
  id: string;
  email: string | null;
  full_name: string;
  external_state: string | null;
  external_school: string | null;
  grade_level: string | null;
  contact_phone: string | null;
};
const maxVideoBytes = 50 * 1024 * 1024;
const allowedVideoTypes = new Set([
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-m4v',
]);

export default function PortalScreen() {
  const { profile, signOut } = useAuth();
  const [kind, setKind] = useState<PostKind>('news');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [managedPosts, setManagedPosts] = useState<SchoolPost[]>([]);
  const [teacherApplication, setTeacherApplication] = useState<TeacherApplication | null>(null);
  const [externalEnrollments, setExternalEnrollments] = useState<ExternalEnrollment[]>([]);
  const [reviewingEnrollmentId, setReviewingEnrollmentId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [postToDelete, setPostToDelete] = useState<SchoolPost | null>(null);
  const [video, setVideo] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [loadingData, setLoadingData] = useState(profile?.role !== 'student');
  const [loadingPosts, setLoadingPosts] = useState(profile?.role !== 'student');
  const [loadingTeacherProfile, setLoadingTeacherProfile] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeKind, setNoticeKind] = useState<'error' | 'success' | 'info'>('error');

  const loadCurriculum = useCallback(async () => {
    try {
      const [nextSubjects, nextLessons] = await Promise.all([loadSubjects(), loadLessons()]);
      setSubjects(nextSubjects);
      setLessons(nextLessons);
    } catch (loadError) {
      setNoticeKind('error');
      setNotice(errorMessage(loadError));
    } finally {
      setLoadingData(false);
    }
  }, []);

  const loadMyPosts = useCallback(async () => {
    if (!profile || profile.role === 'student') return;
    setLoadingPosts(true);
    try {
      const { data, error: postsError } = await requireSupabase()
        .from('posts')
        .select('*')
        .order('created_at', { ascending: false });
      if (postsError) throw postsError;
      setManagedPosts(data);
    } catch (loadError) {
      setNoticeKind('error');
      setNotice(errorMessage(loadError));
    } finally {
      setLoadingPosts(false);
    }
  }, [profile]);

  const loadTeacherApplication = useCallback(async () => {
    const userId = profile?.id;
    if (!userId) return;
    setLoadingTeacherProfile(true);
    try {
      const { data, error: applicationError } = await requireSupabase()
        .from('teacher_applications')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (applicationError) throw applicationError;
      setTeacherApplication(data);
    } catch (loadError) {
      setNoticeKind('error');
      setNotice(errorMessage(loadError));
    } finally {
      setLoadingTeacherProfile(false);
    }
  }, [profile?.id]);

  const loadExternalEnrollments = useCallback(async () => {
    if (profile?.role !== 'admin') return;
    try {
      const { data, error: requestsError } = await requireSupabase()
        .from('profiles')
        .select(
          'id, email, full_name, external_state, external_school, grade_level, contact_phone',
        )
        .eq('institution_type', 'external')
        .eq('access_status', 'pending')
        .order('created_at', { ascending: true });
      if (requestsError) throw requestsError;
      setExternalEnrollments(data);
    } catch (loadError) {
      setNoticeKind('error');
      setNotice(errorMessage(loadError));
    }
  }, [profile?.role]);

  useEffect(() => {
    if (profile?.role === 'student') return;
    const timer = setTimeout(() => void loadCurriculum(), 0);
    return () => clearTimeout(timer);
  }, [loadCurriculum, profile?.role]);

  useEffect(() => {
    if (profile?.role === 'student') return;
    const timer = setTimeout(() => void loadMyPosts(), 0);
    return () => clearTimeout(timer);
  }, [loadMyPosts, profile?.role]);

  useEffect(() => {
    const timer = setTimeout(() => void loadTeacherApplication(), 0);
    return () => clearTimeout(timer);
  }, [loadTeacherApplication]);

  useEffect(() => {
    const timer = setTimeout(() => void loadExternalEnrollments(), 0);
    return () => clearTimeout(timer);
  }, [loadExternalEnrollments]);

  async function pickVideo() {
    setNotice('');
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      allowsEditing: false,
      quality: 1,
    });
    if (result.canceled) return;
    const selected = result.assets[0];
    if (!selected) return;
    if (selected.fileSize !== undefined && selected.fileSize > maxVideoBytes) {
      setNoticeKind('error');
      setNotice('حجم الفيديو يتجاوز الحد المسموح وهو ٥٠ ميغابايت.');
      return;
    }
    const mimeType = selected.mimeType?.toLowerCase();
    if (mimeType && !allowedVideoTypes.has(mimeType)) {
      setNoticeKind('error');
      setNotice('صيغة الفيديو غير مدعومة. استخدم MP4 أو MOV أو WEBM.');
      return;
    }
    setVideo(selected);
  }

  async function publishPost() {
    if (!profile || profile.role === 'student') return;
    setNotice('');
    if (title.trim().length < 3) {
      setNoticeKind('error');
      setNotice('أدخل عنواناً لا يقل عن ٣ أحرف.');
      return;
    }
    if (kind === 'video' && !video) {
      setNoticeKind('error');
      setNotice('اختر ملف فيديو قبل النشر.');
      return;
    }
    if (video?.fileSize !== undefined && video.fileSize > maxVideoBytes) {
      setNoticeKind('error');
      setNotice('حجم الفيديو يتجاوز الحد المسموح وهو ٥٠ ميغابايت.');
      return;
    }
    if (video?.mimeType && !allowedVideoTypes.has(video.mimeType.toLowerCase())) {
      setNoticeKind('error');
      setNotice('صيغة الفيديو غير مدعومة. استخدم MP4 أو MOV أو WEBM.');
      return;
    }

    setPublishing(true);
    let uploadedPath: string | null = null;
    try {
      const client = requireSupabase();
      let mimeType: string | null = null;
      if (kind === 'video' && video) {
        mimeType = video.mimeType?.toLowerCase() ?? mimeTypeFromName(video.fileName);
        const safeName = (video.fileName ?? 'lesson-video.mp4').replace(/[^a-zA-Z0-9._-]/g, '-');
        uploadedPath = `${profile.id}/${Date.now()}-${safeName}`;
        const response = await fetch(video.uri);
        if (!response.ok) throw new Error('تعذّر قراءة ملف الفيديو من الجهاز.');
        const fileData = await response.arrayBuffer();
        if (fileData.byteLength > maxVideoBytes) {
          throw new Error('حجم الفيديو يتجاوز الحد المسموح وهو ٥٠ ميغابايت.');
        }
        const { error: uploadError } = await client.storage
          .from('school-media')
          .upload(uploadedPath, fileData, { contentType: mimeType, upsert: false });
        if (uploadError) throw uploadError;
      }

      const { error: insertError } = await client.from('posts').insert({
        author_id: profile.id,
        post_type: kind,
        title: title.trim(),
        body: body.trim(),
        subject_id: subjectId || null,
        lesson_id: lessonId || null,
        video_path: uploadedPath,
        video_mime_type: mimeType,
        is_published: true,
      });
      if (insertError) {
        if (uploadedPath) {
          const { error: cleanupError } = await client.storage.from('school-media').remove([uploadedPath]);
          if (cleanupError) {
            throw new Error(
              `${insertError.message} وتعذّر حذف الفيديو المرفوع غير المرتبط: ${cleanupError.message}`,
            );
          }
        }
        throw insertError;
      }

      setTitle('');
      setBody('');
      setVideo(null);
      setSubjectId('');
      setLessonId('');
      setNoticeKind('success');
      setNotice('تم نشر المحتوى بنجاح، وأصبح متاحاً للطلاب.');
      await loadMyPosts();
    } catch (publishError) {
      setNoticeKind('error');
      setNotice(errorMessage(publishError));
    } finally {
      setPublishing(false);
    }
  }

  async function deleteOwnPost() {
    if (!profile || !postToDelete || profile.role === 'student') return;
    setDeletingPost(true);
    setNotice('');
    try {
      const client = requireSupabase();
      const { error: deleteError } = await client
        .from('posts')
        .delete()
        .eq('id', postToDelete.id)
        .eq('author_id', profile.id);
      if (deleteError) throw deleteError;

      setManagedPosts((current) => current.filter((post) => post.id !== postToDelete.id));
      const deletedPost = postToDelete;
      setPostToDelete(null);

      if (deletedPost.video_path) {
        const { error: storageError } = await client.storage
          .from('school-media')
          .remove([deletedPost.video_path]);
        if (storageError) {
          setNoticeKind('error');
          setNotice(`حُذف المنشور، لكن تعذّر حذف ملف الفيديو: ${storageError.message}`);
          return;
        }
      }

      setNoticeKind('success');
      setNotice('تم حذف المنشور.');
    } catch (deleteError) {
      setNoticeKind('error');
      setNotice(errorMessage(deleteError));
    } finally {
      setDeletingPost(false);
    }
  }

  async function reviewExternalEnrollment(userId: string, status: 'approved' | 'rejected') {
    setReviewingEnrollmentId(userId);
    setNotice('');
    try {
      const { error: reviewError } = await requireSupabase().rpc('review_external_registration', {
        _user_id: userId,
        _status: status,
      });
      if (reviewError) throw reviewError;
      setExternalEnrollments((current) => current.filter((entry) => entry.id !== userId));
      setNoticeKind('success');
      setNotice(status === 'approved' ? 'تم اعتماد طلب الانضمام.' : 'تم رفض طلب الانضمام.');
    } catch (reviewError) {
      setNoticeKind('error');
      setNotice(errorMessage(reviewError));
    } finally {
      setReviewingEnrollmentId('');
    }
  }

  async function handleSignOut() {
    setNotice('');
    try {
      await signOut();
    } catch (signOutError) {
      setNoticeKind('error');
      setNotice(errorMessage(signOutError));
    }
  }

  const isTeacher = profile?.role === 'teacher' || profile?.role === 'admin';
  const visibleLessons = lessons.filter((lesson) => !subjectId || lesson.subject_id === subjectId);

  return (
    <SchoolScreen>
      <SchoolHeader
        title={isTeacher ? 'بوابة المعلم' : 'حسابي'}
        subtitle={
          isTeacher
            ? 'شارك الأخبار والشروحات مع مجتمع المدرسة.'
            : 'بيانات حسابك وإعدادات الوصول إلى بوابة آية.'
        }
      />
      {notice ? <Notice message={notice} kind={noticeKind} /> : null}
      {profile ? (
        <Panel style={styles.profilePanel}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{profile.full_name.charAt(0)}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>{profile.full_name}</Text>
            <Text style={styles.profileEmail}>{profile.email ?? 'لا يوجد بريد مرتبط'}</Text>
            <Text style={styles.roleLabel}>
              {profile.role === 'student' ? 'طالب' : profile.role === 'teacher' ? 'معلم' : 'إدارة'}
            </Text>
          </View>
        </Panel>
      ) : null}
      {profile?.role === 'admin' ? (
        <View style={styles.postsSection}>
          <View style={styles.postsHeading}>
            <Text style={styles.postsCount}>{externalEnrollments.length}</Text>
            <View style={styles.postsHeadingText}>
              <Text style={styles.postsTitle}>طلبات المدارس الأخرى</Text>
              <Text style={styles.postsSubtitle}>اعتماد الوصول إلى محتوى أكاديمية آية</Text>
            </View>
          </View>
          {externalEnrollments.length === 0 ? (
            <Panel>
              <Text style={styles.studentBody}>لا توجد طلبات انضمام معلّقة.</Text>
            </Panel>
          ) : null}
          {externalEnrollments.map((request) => (
            <Panel key={request.id}>
              <Text style={styles.postTitle}>{request.full_name}</Text>
              <Text style={styles.teacherProfileValue}>البريد: {request.email ?? 'غير متاح'}</Text>
              <Text style={styles.teacherProfileValue}>
                المدرسة: {request.external_school ?? 'غير محددة'}
              </Text>
              <Text style={styles.teacherProfileValue}>
                الولاية: {request.external_state ?? 'غير محددة'}
              </Text>
              <Text style={styles.teacherProfileValue}>
                الصف: {request.grade_level ?? 'غير محدد'}
              </Text>
              {request.contact_phone ? (
                <Text style={styles.teacherProfileValue}>الهاتف: {request.contact_phone}</Text>
              ) : null}
              <View style={styles.confirmActions}>
                <View style={styles.confirmAction}>
                  <SchoolButton
                    label="اعتماد"
                    onPress={() => void reviewExternalEnrollment(request.id, 'approved')}
                    loading={reviewingEnrollmentId === request.id}
                    disabled={Boolean(reviewingEnrollmentId)}
                  />
                </View>
                <View style={styles.confirmAction}>
                  <SchoolButton
                    label="رفض"
                    onPress={() => void reviewExternalEnrollment(request.id, 'rejected')}
                    secondary
                    disabled={Boolean(reviewingEnrollmentId)}
                  />
                </View>
              </View>
            </Panel>
          ))}
        </View>
      ) : null}
      {isTeacher && teacherApplication ? (
        <Panel style={styles.teacherProfilePanel}>
          <Text style={styles.teacherProfileTitle}>الملف المهني</Text>
          <Text style={styles.teacherProfileValue}>التخصص: {teacherApplication.subject}</Text>
          <Text style={styles.teacherProfileValue}>
            البريد الوظيفي: {teacherApplication.work_email}
          </Text>
          <Text style={styles.teacherProfileValue}>الهاتف: {teacherApplication.phone}</Text>
        </Panel>
      ) : null}
      {profile?.role === 'student' && teacherApplication ? (
        <Panel style={styles.applicationPanel}>
          <Text style={styles.teacherProfileTitle}>طلب حساب المعلم</Text>
          <Text style={styles.teacherProfileValue}>التخصص: {teacherApplication.subject}</Text>
          <Text style={styles.teacherProfileValue}>
            الحالة: {teacherApplication.status === 'pending'
              ? 'بانتظار مراجعة الإدارة'
              : teacherApplication.status === 'approved'
                ? 'تمت الموافقة، جارٍ تفعيل الصلاحيات'
                : 'لم تتم الموافقة على الطلب'}
          </Text>
          {loadingTeacherProfile ? <Text style={styles.teacherProfileValue}>جارٍ تحديث الحالة…</Text> : null}
          <Text style={styles.applicationHint}>
            ستبقى أدوات الطالب متاحة، وتُفتح أدوات المعلم بعد اعتماد الإدارة.
          </Text>
        </Panel>
      ) : null}

      {isTeacher ? (
        <Panel>
          <Text style={styles.formTitle}>إنشاء منشور</Text>
          <Text style={styles.formSubtitle}>المحتوى المنشور يظهر للطلاب ضمن أخبار المدرسة.</Text>
          <View style={styles.kindSelector}>
            <KindOption label="خبر مدرسي" selected={kind === 'news'} onPress={() => setKind('news')} />
            <KindOption label="فيديو تعليمي" selected={kind === 'video'} onPress={() => setKind('video')} />
          </View>
          <SchoolField
            label="عنوان المنشور"
            placeholder="مثال: مراجعة الوحدة الأولى"
            value={title}
            onChangeText={setTitle}
            maxLength={180}
          />
          <SchoolField
            label="التفاصيل"
            placeholder="أضف وصفاً أو تعليمات للطلاب…"
            value={body}
            onChangeText={setBody}
            multiline
            maxLength={10000}
          />
          {loadingData ? <LoadingState label="جارٍ تحميل المواد…" /> : null}
          <Text style={styles.fieldLabel}>المادة (اختياري)</Text>
          <View style={styles.chips}>
            <ChoiceChip label="بلا تحديد" selected={!subjectId} onPress={() => { setSubjectId(''); setLessonId(''); }} />
            {subjects.map((subject) => (
              <ChoiceChip
                key={subject.id}
                label={subject.name}
                selected={subjectId === subject.id}
                onPress={() => { setSubjectId(subject.id); setLessonId(''); }}
              />
            ))}
          </View>
          <Text style={styles.fieldLabel}>الدرس (اختياري)</Text>
          <View style={styles.chips}>
            <ChoiceChip label="بلا تحديد" selected={!lessonId} onPress={() => setLessonId('')} />
            {visibleLessons.map((lesson) => (
              <ChoiceChip
                key={lesson.id}
                label={lesson.title}
                selected={lessonId === lesson.id}
                onPress={() => setLessonId(lesson.id)}
              />
            ))}
          </View>
          {kind === 'video' ? (
            <View style={styles.videoPicker}>
              <SchoolButton
                label={video ? 'اختيار فيديو آخر' : 'اختيار فيديو من الجهاز'}
                onPress={() => void pickVideo()}
                secondary
              />
              <Text style={styles.fileHint}>
                {video
                  ? `${video.fileName ?? 'فيديو محدد'}${video.fileSize ? ` · ${Math.ceil(video.fileSize / 1024 / 1024)} MB` : ''}`
                  : 'MP4 أو MOV أو WEBM · الحد الأقصى ٥٠ ميغابايت'}
              </Text>
            </View>
          ) : null}
          <SchoolButton
            label="نشر الآن"
            onPress={() => void publishPost()}
            loading={publishing}
            disabled={loadingData}
          />
          <Text style={styles.securityHint}>
            تُرفع الفيديوهات إلى مساحة تخزين خاصة ولا يمكن تشغيلها إلا عبر رابط مؤقت للمستخدمين المسجلين.
          </Text>
        </Panel>
      ) : (
        <Panel>
          <Text style={styles.studentTitle}>مرحباً بك في بوابة آية</Text>
          <Text style={styles.studentBody}>
            يمكنك استعراض الدروس والفيديوهات والتعليق على منشورات المعلمين ومراسلتهم. صلاحيات النشر
            مخصصة للمعلمين الذين تعتمدهم إدارة المدرسة.
          </Text>
        </Panel>
      )}
      {isTeacher ? (
        <View style={styles.postsSection}>
          <View style={styles.postsHeading}>
            <Text style={styles.postsCount}>{managedPosts.length}</Text>
            <View style={styles.postsHeadingText}>
              <Text style={styles.postsTitle}>إدارة المنشورات</Text>
              <Text style={styles.postsSubtitle}>أخبار وفيديوهات المدرسة</Text>
            </View>
          </View>
          {loadingPosts ? <LoadingState label="جارٍ تحميل منشوراتك…" /> : null}
          {!loadingPosts && managedPosts.length === 0 ? (
            <Panel>
              <Text style={styles.studentBody}>لا توجد منشورات بعد. يمكنك إنشاء أول منشور أعلاه.</Text>
            </Panel>
          ) : null}
          {managedPosts.map((post) => (
            <Panel key={post.id} style={styles.postRow}>
              <View style={styles.postInfo}>
                <Text style={styles.postKind}>{post.post_type === 'video' ? 'فيديو تعليمي' : 'خبر مدرسي'}</Text>
                <Text style={styles.postTitle}>{post.title}</Text>
                <Text style={styles.postDate}>{formatDate(post.created_at)}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`حذف ${post.title}`}
                disabled={deletingPost}
                onPress={() => setPostToDelete(post)}
                style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed, deletingPost && styles.disabled]}>
                <Text style={styles.deleteButtonText}>حذف</Text>
              </Pressable>
            </Panel>
          ))}
          {postToDelete ? (
            <Panel style={styles.confirmPanel}>
              <Text style={styles.confirmTitle}>تأكيد حذف المنشور</Text>
              <Text style={styles.confirmBody}>
                سيتم حذف «{postToDelete.title}» وتعليقاته نهائياً من موجز الطلاب.
              </Text>
              <View style={styles.confirmActions}>
                <View style={styles.confirmAction}>
                  <SchoolButton
                    label={deletingPost ? 'جارٍ الحذف…' : 'تأكيد الحذف'}
                    onPress={() => void deleteOwnPost()}
                    loading={deletingPost}
                  />
                </View>
                <View style={styles.confirmAction}>
                  <SchoolButton
                    label="إلغاء"
                    onPress={() => setPostToDelete(null)}
                    disabled={deletingPost}
                    secondary
                  />
                </View>
              </View>
            </Panel>
          ) : null}
        </View>
      ) : null}
      <SchoolButton label="تسجيل الخروج" onPress={() => void handleSignOut()} secondary />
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

function KindOption({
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
      style={[styles.kindOption, selected && styles.kindOptionSelected]}>
      <Text style={[styles.kindOptionText, selected && styles.kindOptionTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function mimeTypeFromName(fileName?: string | null) {
  const extension = fileName?.split('.').pop()?.toLowerCase();
  const types: Record<string, string> = {
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
    m4v: 'video/x-m4v',
  };
  const mimeType = extension ? types[extension] : undefined;
  if (!mimeType) throw new Error('تعذّر تحديد صيغة الفيديو. أعد اختيار ملف MP4 أو MOV أو WEBM.');
  return mimeType;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('ar', { dateStyle: 'medium' }).format(new Date(value));
}

const styles = StyleSheet.create({
  profilePanel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: schoolColors.blueTint,
  },
  avatarText: {
    color: schoolColors.primary,
    fontFamily: Fonts.bold,
    fontSize: 18,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 14,
    textAlign: 'right',
  },
  profileEmail: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    textAlign: 'right',
    marginTop: 2,
  },
  roleLabel: {
    color: schoolColors.accent,
    fontFamily: Fonts.semiBold,
    fontSize: 9,
    textAlign: 'right',
    marginTop: 3,
  },
  teacherProfilePanel: {
    backgroundColor: schoolColors.blueTint,
  },
  applicationPanel: {
    borderColor: schoolColors.accent,
  },
  teacherProfileTitle: {
    color: schoolColors.primary,
    fontFamily: Fonts.bold,
    fontSize: 12,
    textAlign: 'right',
    marginBottom: 5,
  },
  teacherProfileValue: {
    color: schoolColors.text,
    fontFamily: Fonts.regular,
    fontSize: 10,
    textAlign: 'right',
    marginTop: 3,
  },
  applicationHint: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    lineHeight: 16,
    textAlign: 'right',
    marginTop: 7,
  },
  formTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 15,
    textAlign: 'right',
  },
  formSubtitle: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    textAlign: 'right',
    marginTop: 3,
    marginBottom: 13,
  },
  kindSelector: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 15,
  },
  kindOption: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 11,
    paddingVertical: 10,
  },
  kindOptionSelected: {
    backgroundColor: schoolColors.blueTint,
    borderColor: schoolColors.accent,
  },
  kindOptionText: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.medium,
    fontSize: 10,
  },
  kindOptionTextSelected: {
    color: schoolColors.primary,
    fontFamily: Fonts.semiBold,
  },
  fieldLabel: {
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
    marginBottom: 12,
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
  videoPicker: {
    marginBottom: 14,
  },
  fileHint: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 8,
    textAlign: 'right',
    marginTop: 6,
  },
  securityHint: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 8,
    lineHeight: 14,
    textAlign: 'right',
    marginTop: 11,
  },
  studentTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    textAlign: 'right',
  },
  studentBody: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 10,
    lineHeight: 19,
    textAlign: 'right',
    marginTop: 6,
  },
  postsSection: {
    marginTop: 8,
  },
  postsHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 9,
  },
  postsHeadingText: {
    flex: 1,
  },
  postsTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 15,
    textAlign: 'right',
  },
  postsSubtitle: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    textAlign: 'right',
    marginTop: 2,
  },
  postsCount: {
    color: schoolColors.accent,
    fontFamily: Fonts.bold,
    fontSize: 16,
  },
  postRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
  },
  postInfo: {
    flex: 1,
  },
  postKind: {
    color: schoolColors.accent,
    fontFamily: Fonts.medium,
    fontSize: 8,
    textAlign: 'right',
  },
  postTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    textAlign: 'right',
    marginTop: 3,
  },
  postDate: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 8,
    textAlign: 'right',
    marginTop: 3,
  },
  deleteButton: {
    borderWidth: 1,
    borderColor: '#E8C6C9',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  deleteButtonText: {
    color: '#A92C38',
    fontFamily: Fonts.semiBold,
    fontSize: 9,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.5,
  },
  confirmPanel: {
    borderColor: '#E8C6C9',
  },
  confirmTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 12,
    textAlign: 'right',
  },
  confirmBody: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 10,
    lineHeight: 18,
    textAlign: 'right',
    marginTop: 5,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 13,
  },
  confirmAction: {
    flex: 1,
  },
});
