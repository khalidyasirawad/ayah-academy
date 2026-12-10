import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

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
import { VideoPlayback } from '@/components/video-playback';
import { Fonts } from '@/constants/theme';
import { paidVideoWhatsappNumber } from '@/constants/school-content';
import type { Lesson, PaidVideo, PaidVideoOrder, Subject } from '@/lib/database.types';
import { loadLessons, loadPublishedPosts, loadSubjects } from '@/lib/school-data';
import type { FeedPost } from '@/lib/school-data';
import { errorMessage, requireSupabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

type VideoSection = 'free' | 'paid';
type PaidVideoCard = {
  video: PaidVideo;
  order: PaidVideoOrder | null;
  signedUrl: string | null;
};
type AdminOrder = {
  order: PaidVideoOrder;
  videoTitle: string;
  studentName: string;
  studentEmail: string | null;
};

const maxVideoBytes = 50 * 1024 * 1024;
const allowedVideoTypes = new Set([
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-m4v',
]);

export default function VideosScreen() {
  const { profile } = useAuth();
  const [section, setSection] = useState<VideoSection>('free');
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [paidVideos, setPaidVideos] = useState<PaidVideoCard[]>([]);
  const [paidOrders, setPaidOrders] = useState<PaidVideoOrder[]>([]);
  const [adminOrders, setAdminOrders] = useState<AdminOrder[]>([]);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedLesson, setSelectedLesson] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeKind, setNoticeKind] = useState<'error' | 'success' | 'info'>('error');
  const [uploading, setUploading] = useState(false);
  const [requestingVideoId, setRequestingVideoId] = useState('');
  const [reviewingOrderId, setReviewingOrderId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priceAmount, setPriceAmount] = useState('');
  const [currency, setCurrency] = useState('SDG');
  const [videoFile, setVideoFile] = useState<ImagePicker.ImagePickerAsset | null>(null);

  const isStaff = profile?.role === 'teacher' || profile?.role === 'admin';
  const isAdmin = profile?.role === 'admin';

  const refresh = useCallback(async () => {
    setError('');
    try {
      const client = requireSupabase();
      const [nextPosts, nextSubjects, nextLessons, videosResult, ordersResult] =
        await Promise.all([
          loadPublishedPosts(),
          loadSubjects(),
          loadLessons(),
          client.from('paid_videos').select('*').order('created_at', { ascending: false }),
          client.from('paid_video_orders').select('*').order('created_at', { ascending: false }),
        ]);
      if (videosResult.error) throw videosResult.error;
      if (ordersResult.error) throw ordersResult.error;

      const nextVideos = videosResult.data;
      const nextOrders = ordersResult.data;
      const latestOrdersByVideo = new Map<string, PaidVideoOrder>();
      for (const order of nextOrders) {
        if (!latestOrdersByVideo.has(order.video_id)) latestOrdersByVideo.set(order.video_id, order);
      }

      const nextPaidVideos = await Promise.all(
        nextVideos.map(async (video) => {
          const order = latestOrdersByVideo.get(video.id) ?? null;
          const canPlay =
            profile?.role === 'teacher' ||
            profile?.role === 'admin' ||
            order?.status === 'approved';
          if (!canPlay) return { video, order, signedUrl: null };
          const { data, error: signedUrlError } = await client.storage
            .from('paid-media')
            .createSignedUrl(video.storage_path, 3600);
          if (signedUrlError) throw signedUrlError;
          return { video, order, signedUrl: data.signedUrl };
        }),
      );

      let nextAdminOrders: AdminOrder[] = [];
      if (profile?.role === 'admin') {
        const pendingOrders = nextOrders.filter((order) => order.status === 'pending');
        const userIds = [...new Set(pendingOrders.map((order) => order.user_id))];
        const profilesResult = userIds.length
          ? await client.from('profiles').select('id, full_name, email').in('id', userIds)
          : { data: [], error: null };
        if (profilesResult.error) throw profilesResult.error;
        const profilesById = new Map(
          (profilesResult.data ?? []).map((user) => [
            user.id,
            { name: user.full_name, email: user.email },
          ]),
        );
        const videosById = new Map(nextVideos.map((video) => [video.id, video.title]));
        nextAdminOrders = pendingOrders.map((order) => ({
          order,
          videoTitle: videosById.get(order.video_id) ?? 'فيديو محذوف',
          studentName: profilesById.get(order.user_id)?.name ?? 'مستخدم',
          studentEmail: profilesById.get(order.user_id)?.email ?? null,
        }));
      }

      setPosts(nextPosts.filter((item) => item.post.post_type === 'video'));
      setSubjects(nextSubjects);
      setLessons(nextLessons);
      setPaidVideos(nextPaidVideos);
      setPaidOrders(nextOrders.filter((order) => order.user_id === profile?.id));
      setAdminOrders(nextAdminOrders);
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

  async function pickPaidVideo() {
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
    setVideoFile(selected);
  }

  async function publishPaidVideo() {
    if (!profile || !isStaff) return;
    setNotice('');
    const amount = Number(priceAmount.replace(',', '.'));
    const normalizedCurrency = currency.trim().toUpperCase();
    if (title.trim().length < 3) {
      setNoticeKind('error');
      setNotice('أدخل عنواناً لا يقل عن ٣ أحرف.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setNoticeKind('error');
      setNotice('أدخل سعراً أكبر من صفر.');
      return;
    }
    if (normalizedCurrency.length < 3 || normalizedCurrency.length > 8) {
      setNoticeKind('error');
      setNotice('أدخل رمز العملة، مثل SDG أو USD.');
      return;
    }
    if (!videoFile) {
      setNoticeKind('error');
      setNotice('اختر ملف الفيديو قبل النشر.');
      return;
    }

    setUploading(true);
    let uploadedPath: string | null = null;
    try {
      const mimeType = videoFile.mimeType?.toLowerCase() ?? mimeTypeFromName(videoFile.fileName);
      if (!allowedVideoTypes.has(mimeType)) {
        throw new Error('صيغة الفيديو غير مدعومة. استخدم MP4 أو MOV أو WEBM.');
      }
      const response = await fetch(videoFile.uri);
      if (!response.ok) throw new Error('تعذّر قراءة ملف الفيديو من الجهاز.');
      const fileData = await response.arrayBuffer();
      if (fileData.byteLength > maxVideoBytes) {
        throw new Error('حجم الفيديو يتجاوز الحد المسموح وهو ٥٠ ميغابايت.');
      }

      const safeName = (videoFile.fileName ?? 'paid-video.mp4').replace(/[^a-zA-Z0-9._-]/g, '-');
      uploadedPath = `${profile.id}/${Date.now()}-${safeName}`;
      const client = requireSupabase();
      const { error: uploadError } = await client.storage
        .from('paid-media')
        .upload(uploadedPath, fileData, { contentType: mimeType, upsert: false });
      if (uploadError) throw uploadError;

      const { error: insertError } = await client.from('paid_videos').insert({
        title: title.trim(),
        description: description.trim(),
        storage_path: uploadedPath,
        price_amount: amount,
        currency: normalizedCurrency,
        is_published: true,
        created_by: profile.id,
      });
      if (insertError) {
        const { error: cleanupError } = await client.storage.from('paid-media').remove([uploadedPath]);
        if (cleanupError) {
          throw new Error(
            `${insertError.message} وتعذّر حذف الفيديو المرفوع غير المرتبط: ${cleanupError.message}`,
          );
        }
        uploadedPath = null;
        throw insertError;
      }

      setTitle('');
      setDescription('');
      setPriceAmount('');
      setVideoFile(null);
      setNoticeKind('success');
      setNotice('تمت إضافة الفيديو إلى قائمة المحتوى المدفوع. سيظل محمياً حتى اعتماد طلبات الوصول.');
      await refresh();
    } catch (publishError) {
      setNoticeKind('error');
      setNotice(errorMessage(publishError));
    } finally {
      setUploading(false);
    }
  }

  async function requestPaidVideo(video: PaidVideo) {
    if (!profile) return;
    setRequestingVideoId(video.id);
    setNotice('');
    try {
      const client = requireSupabase();
      const { data: order, error: requestError } = await client
        .from('paid_video_orders')
        .insert({ video_id: video.id, user_id: profile.id, status: 'pending' })
        .select('*')
        .single();
      if (requestError) throw requestError;

      setPaidOrders((current) => [order, ...current]);
      setNoticeKind('success');
      setNotice('تم تسجيل طلبك. أكمل تنسيق الدفع عبر واتساب، وسيُفتح الفيديو بعد اعتماد الإدارة.');
      try {
        await Linking.openURL(
          `https://wa.me/${paidVideoWhatsappNumber}?text=${encodeURIComponent(
            `السلام عليكم، أرغب بالاشتراك في الفيديو التعليمي: ${video.title}.`,
          )}`,
        );
      } catch (linkError) {
        setNoticeKind('error');
        setNotice(
          `تم تسجيل طلبك، لكن تعذّر فتح واتساب: ${errorMessage(linkError)}. يمكنك التواصل مع الإدارة على ${paidVideoWhatsappNumber}.`,
        );
      }
    } catch (requestError) {
      setNoticeKind('error');
      setNotice(errorMessage(requestError));
    } finally {
      setRequestingVideoId('');
    }
  }

  async function reviewPaidOrder(orderId: string, status: 'approved' | 'rejected') {
    if (!profile || !isAdmin) return;
    setReviewingOrderId(orderId);
    setNotice('');
    try {
      const { error: reviewError } = await requireSupabase()
        .from('paid_video_orders')
        .update({
          status,
          reviewed_at: new Date().toISOString(),
          reviewed_by: profile.id,
        })
        .eq('id', orderId);
      if (reviewError) throw reviewError;
      setNoticeKind('success');
      setNotice(status === 'approved' ? 'تم اعتماد الدفع وفتح الفيديو للمستخدم.' : 'تم رفض الطلب.');
      await refresh();
    } catch (reviewError) {
      setNoticeKind('error');
      setNotice(errorMessage(reviewError));
    } finally {
      setReviewingOrderId('');
    }
  }

  return (
    <SchoolScreen>
      <SchoolHeader
        title="مكتبة الفيديو"
        subtitle="شروحات المدرسة ومحتوى إضافي مدفوع معتمد."
      />
      <View style={styles.sectionSelector}>
        <SectionOption
          label="فيديوهات المدرسة"
          selected={section === 'free'}
          onPress={() => setSection('free')}
        />
        <SectionOption
          label="محتوى مدفوع"
          selected={section === 'paid'}
          onPress={() => setSection('paid')}
        />
      </View>

      {notice ? <Notice message={notice} kind={noticeKind} /> : null}
      {error ? <Notice message={error} /> : null}
      {loading ? <LoadingState label="جارٍ تحميل مكتبة الفيديو…" /> : null}

      {section === 'free' ? (
        <>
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
            <FreeVideoCard key={item.post.id} item={item} />
          ))}
        </>
      ) : (
        <>
          <Panel style={styles.paidIntro}>
            <Text style={styles.paidTitle}>فيديوهات باشتراك</Text>
            <Text style={styles.emptyText}>
              تواصل عبر واتساب لترتيب الدفع. بعد تأكيد الدفع، تعتمد الإدارة طلبك ويفتح الفيديو في
              حسابك.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                void Linking.openURL(`https://wa.me/${paidVideoWhatsappNumber}`)
              }>
              <Text style={styles.whatsappLink}>واتساب: +249 129 959 572</Text>
            </Pressable>
          </Panel>

          {isStaff ? (
            <Panel>
              <Text style={styles.paidTitle}>إضافة فيديو مدفوع</Text>
              <SchoolField
                label="عنوان الفيديو"
                placeholder="مثال: مراجعة نهائية في الفيزياء"
                value={title}
                onChangeText={setTitle}
                maxLength={180}
              />
              <SchoolField
                label="الوصف (اختياري)"
                placeholder="اكتب نبذة عن محتوى الفيديو"
                value={description}
                onChangeText={setDescription}
                multiline
                maxLength={5000}
              />
              <SchoolField
                label="السعر"
                placeholder="مثال: 5000"
                value={priceAmount}
                onChangeText={setPriceAmount}
                keyboardType="decimal-pad"
                maxLength={12}
              />
              <SchoolField
                label="رمز العملة"
                placeholder="SDG"
                value={currency}
                onChangeText={setCurrency}
                autoCapitalize="characters"
                maxLength={8}
              />
              <SchoolButton
                label={videoFile ? 'اختيار فيديو آخر' : 'اختيار ملف الفيديو'}
                onPress={() => void pickPaidVideo()}
                secondary
              />
              <Text style={styles.fileHint}>
                {videoFile
                  ? `${videoFile.fileName ?? 'فيديو محدد'}${
                      videoFile.fileSize ? ` · ${Math.ceil(videoFile.fileSize / 1024 / 1024)} MB` : ''
                    }`
                  : 'MP4 أو MOV أو WEBM · الحد الأقصى ٥٠ ميغابايت'}
              </Text>
              <SchoolButton
                label="نشر في قائمة الفيديوهات المدفوعة"
                onPress={() => void publishPaidVideo()}
                loading={uploading}
                disabled={!videoFile}
              />
              <Text style={styles.securityHint}>
                يُحفظ الفيديو في مساحة خاصة. لا يستطيع المستخدم تشغيله حتى تسجل الإدارة تأكيد الدفع.
              </Text>
            </Panel>
          ) : null}

          {isAdmin ? (
            <View style={styles.adminOrders}>
              <Text style={styles.filterTitle}>طلبات الدفع بانتظار المراجعة</Text>
              {adminOrders.length === 0 ? (
                <Panel>
                  <Text style={styles.emptyText}>لا توجد طلبات دفع معلّقة.</Text>
                </Panel>
              ) : null}
              {adminOrders.map(({ order, videoTitle, studentName, studentEmail }) => (
                <Panel key={order.id}>
                  <Text style={styles.paidTitle}>{videoTitle}</Text>
                  <Text style={styles.orderDetail}>{studentName}</Text>
                  <Text style={styles.orderDetail}>{studentEmail ?? order.user_id}</Text>
                  <View style={styles.orderActions}>
                    <View style={styles.orderAction}>
                      <SchoolButton
                        label="اعتماد الدفع"
                        onPress={() => void reviewPaidOrder(order.id, 'approved')}
                        loading={reviewingOrderId === order.id}
                        disabled={Boolean(reviewingOrderId)}
                      />
                    </View>
                    <View style={styles.orderAction}>
                      <SchoolButton
                        label="رفض"
                        onPress={() => void reviewPaidOrder(order.id, 'rejected')}
                        secondary
                        disabled={Boolean(reviewingOrderId)}
                      />
                    </View>
                  </View>
                </Panel>
              ))}
            </View>
          ) : null}

          {!loading && paidVideos.length === 0 ? (
            <Panel>
              <Text style={styles.emptyTitle}>قريباً</Text>
              <Text style={styles.emptyText}>
                ستظهر هنا الفيديوهات المدفوعة عندما ترفعها إدارة الأكاديمية.
              </Text>
            </Panel>
          ) : null}
          {paidVideos.map(({ video, order, signedUrl }) => {
            const currentOrder = paidOrders.find((entry) => entry.video_id === video.id) ?? order;
            return (
              <Panel key={video.id}>
                <View style={styles.videoHeading}>
                  <Text style={styles.price}>
                    {new Intl.NumberFormat('ar').format(video.price_amount)} {video.currency}
                  </Text>
                  <View style={styles.videoTitleWrap}>
                    <Text style={styles.paidTitle}>{video.title}</Text>
                  </View>
                </View>
                {video.description ? <Text style={styles.emptyText}>{video.description}</Text> : null}
                {signedUrl ? (
                  <VideoPlayback uri={signedUrl} title={video.title} />
                ) : currentOrder?.status === 'pending' ? (
                  <Text style={styles.pendingOrder}>تم إرسال الطلب · بانتظار تأكيد الإدارة</Text>
                ) : (
                  <SchoolButton
                    label={requestingVideoId === video.id ? 'جارٍ تسجيل الطلب…' : 'اطلب عبر واتساب'}
                    onPress={() => void requestPaidVideo(video)}
                    loading={requestingVideoId === video.id}
                    disabled={Boolean(requestingVideoId)}
                  />
                )}
              </Panel>
            );
          })}
          {paidOrders.some((order) => order.status === 'rejected') ? (
            <Text style={styles.orderHint}>
              إذا رُفض طلبك، تواصل مع الإدارة عبر واتساب قبل إرسال طلب جديد.
            </Text>
          ) : null}
        </>
      )}
      <SchoolButton label="تحديث المكتبة" onPress={() => void refresh()} secondary disabled={loading} />
    </SchoolScreen>
  );
}

function FreeVideoCard({ item }: { item: FeedPost }) {
  return (
    <Panel>
      <Text style={styles.paidTitle}>{item.post.title}</Text>
      {item.subjectName ? <Text style={styles.orderDetail}>{item.subjectName}</Text> : null}
      {item.post.body ? <Text style={styles.emptyText}>{item.post.body}</Text> : null}
      {item.videoUrl ? <VideoPlayback uri={item.videoUrl} title={item.post.title} /> : null}
    </Panel>
  );
}

function SectionOption({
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
      style={[styles.sectionOption, selected && styles.selectedSectionOption]}>
      <Text style={[styles.sectionText, selected && styles.selectedSectionText]}>{label}</Text>
    </Pressable>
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

const styles = StyleSheet.create({
  sectionSelector: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 15,
  },
  sectionOption: {
    flex: 1,
    minHeight: 42,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 12,
    backgroundColor: '#ffffff',
  },
  selectedSectionOption: {
    backgroundColor: schoolColors.primary,
    borderColor: schoolColors.primary,
  },
  sectionText: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.semiBold,
    fontSize: 10,
  },
  selectedSectionText: {
    color: '#ffffff',
  },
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
  paidIntro: {
    backgroundColor: schoolColors.blueTint,
    borderColor: schoolColors.blueTint,
  },
  paidTitle: {
    color: schoolColors.primary,
    fontFamily: Fonts.bold,
    fontSize: 13,
    textAlign: 'right',
    marginBottom: 6,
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
  whatsappLink: {
    color: schoolColors.accent,
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    textAlign: 'right',
    marginTop: 10,
  },
  fileHint: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    textAlign: 'right',
    marginTop: 7,
    marginBottom: 12,
  },
  securityHint: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    lineHeight: 16,
    textAlign: 'right',
    marginTop: 9,
  },
  videoHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 5,
  },
  videoTitleWrap: {
    flex: 1,
  },
  price: {
    color: schoolColors.accent,
    fontFamily: Fonts.bold,
    fontSize: 11,
  },
  pendingOrder: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.semiBold,
    fontSize: 10,
    textAlign: 'right',
    marginTop: 10,
  },
  orderDetail: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 10,
    textAlign: 'right',
    marginBottom: 4,
  },
  adminOrders: {
    marginBottom: 14,
  },
  orderActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  orderAction: {
    flex: 1,
  },
  orderHint: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    lineHeight: 16,
    textAlign: 'right',
    marginBottom: 12,
  },
});
