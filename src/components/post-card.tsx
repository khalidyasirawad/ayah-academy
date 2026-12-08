import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { schoolColors } from '@/components/school-ui';
import { VideoPlayback } from '@/components/video-playback';
import type { FeedPost } from '@/lib/school-data';
import { errorMessage, requireSupabase } from '@/lib/supabase';
import { loadComments } from '@/lib/school-data';
import type { SchoolComment } from '@/lib/database.types';
import { Fonts } from '@/constants/theme';
import { useAuth } from '@/providers/auth-provider';

export function PostCard({ item }: { item: FeedPost }) {
  const { profile } = useAuth();
  const [comments, setComments] = useState<SchoolComment[]>([]);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [sendingComment, setSendingComment] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState('');
  const [error, setError] = useState('');

  async function toggleComments() {
    setError('');
    if (!commentsOpen && comments.length === 0) {
      setLoadingComments(true);
      try {
        setComments(await loadComments(item.post.id));
      } catch (loadError) {
        setError(errorMessage(loadError));
      } finally {
        setLoadingComments(false);
      }
    }
    setCommentsOpen((open) => !open);
  }

  async function submitComment() {
    const body = comment.trim();
    if (!body || !profile) return;
    setSendingComment(true);
    setError('');
    try {
      const { error: insertError } = await requireSupabase().from('comments').insert({
        post_id: item.post.id,
        author_id: profile.id,
        body,
      });
      if (insertError) throw insertError;
      setComment('');
      setComments(await loadComments(item.post.id));
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setSendingComment(false);
    }
  }

  async function deleteComment(commentId: string) {
    setDeletingCommentId(commentId);
    setError('');
    try {
      const { error: deleteError } = await requireSupabase()
        .from('comments')
        .delete()
        .eq('id', commentId);
      if (deleteError) throw deleteError;
      setComments((current) => current.filter((entry) => entry.id !== commentId));
    } catch (deleteError) {
      setError(errorMessage(deleteError));
    } finally {
      setDeletingCommentId('');
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.postHeader}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{item.authorName.trim().charAt(0) || 'م'}</Text>
        </View>
        <View style={styles.authorInfo}>
          <Text style={styles.authorName}>{item.authorName}</Text>
          <Text style={styles.postMeta}>
            {item.post.post_type === 'video' ? 'فيديو تعليمي' : 'إعلان مدرسي'} ·{' '}
            {formatDate(item.post.created_at)}
          </Text>
        </View>
        <View style={styles.typePill}>
          <Text style={styles.typeText}>{item.post.post_type === 'video' ? 'فيديو' : 'خبر'}</Text>
        </View>
      </View>

      {item.subjectName ? (
        <Text style={styles.subjectLabel}>
          {item.subjectName}
          {item.lessonTitle ? ` · ${item.lessonTitle}` : ''}
        </Text>
      ) : null}
      <Text style={styles.title}>{item.post.title}</Text>
      {item.post.body ? <Text style={styles.body}>{item.post.body}</Text> : null}
      {item.videoUrl ? <VideoPlayback uri={item.videoUrl} title={item.post.title} /> : null}

      <View style={styles.divider} />
      <Pressable onPress={() => void toggleComments()} style={styles.commentToggle}>
        <Text style={styles.commentToggleText}>
          {loadingComments ? 'جارٍ تحميل التعليقات…' : commentsOpen ? 'إخفاء التعليقات' : 'التعليقات'}
        </Text>
        <Text style={styles.commentCount}>{commentsOpen ? comments.length : '＋'}</Text>
      </Pressable>

      {commentsOpen ? (
        <View style={styles.comments}>
          {comments.map((entry) => (
            <View key={entry.id} style={styles.commentRow}>
              <Text style={styles.commentBody}>{entry.body}</Text>
              <View style={styles.commentFooter}>
                <Text style={styles.commentAuthor}>
                  {entry.author_id === profile?.id ? 'أنت' : 'عضو في المدرسة'}
                </Text>
                {profile &&
                (profile.role === 'teacher' ||
                  profile.role === 'admin' ||
                  entry.author_id === profile.id) ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={deletingCommentId === entry.id}
                    onPress={() => void deleteComment(entry.id)}>
                    <Text style={styles.deleteComment}>
                      {deletingCommentId === entry.id ? '…' : 'حذف'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))}
          {comments.length === 0 && !loadingComments ? (
            <Text style={styles.noComments}>كن أول من يعلّق.</Text>
          ) : null}
          {profile?.role === 'student' ? (
            <View style={styles.commentComposer}>
              <TextInput
                value={comment}
                onChangeText={setComment}
                placeholder="اكتب تعليقاً مناسباً…"
                placeholderTextColor={schoolColors.textSecondary}
                style={styles.commentInput}
                textAlign="right"
                maxLength={2000}
                returnKeyType="send"
                onSubmitEditing={() => void submitComment()}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="إرسال التعليق"
                disabled={sendingComment || !comment.trim()}
                onPress={() => void submitComment()}
                style={({ pressed }) => [
                  styles.sendButton,
                  (pressed || sendingComment || !comment.trim()) && styles.dimmed,
                ]}>
                <Text style={styles.sendButtonText}>{sendingComment ? '…' : 'إرسال'}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('ar', { dateStyle: 'medium' }).format(new Date(value));
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 17,
    backgroundColor: '#ffffff',
    padding: 14,
    marginBottom: 12,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  avatar: {
    width: 39,
    height: 39,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: schoolColors.blueTint,
  },
  avatarText: {
    color: schoolColors.primary,
    fontFamily: Fonts.bold,
    fontSize: 16,
  },
  authorInfo: {
    flex: 1,
  },
  authorName: {
    color: schoolColors.text,
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    textAlign: 'right',
  },
  postMeta: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    textAlign: 'right',
    marginTop: 2,
  },
  typePill: {
    borderRadius: 10,
    backgroundColor: schoolColors.blueTint,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  typeText: {
    color: schoolColors.primary,
    fontFamily: Fonts.semiBold,
    fontSize: 9,
  },
  subjectLabel: {
    color: schoolColors.accent,
    fontFamily: Fonts.semiBold,
    fontSize: 10,
    textAlign: 'right',
    marginTop: 13,
  },
  title: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 15,
    textAlign: 'right',
    marginTop: 10,
  },
  body: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 11,
    lineHeight: 20,
    textAlign: 'right',
    marginTop: 6,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: schoolColors.border,
    marginTop: 13,
  },
  commentToggle: {
    minHeight: 37,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  commentToggleText: {
    color: schoolColors.primary,
    fontFamily: Fonts.semiBold,
    fontSize: 10,
  },
  commentCount: {
    color: schoolColors.accent,
    fontFamily: Fonts.semiBold,
    fontSize: 13,
  },
  comments: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: schoolColors.border,
    paddingTop: 10,
  },
  commentRow: {
    borderRadius: 10,
    backgroundColor: schoolColors.surface,
    padding: 9,
    marginBottom: 7,
  },
  commentBody: {
    color: schoolColors.text,
    fontFamily: Fonts.regular,
    fontSize: 10,
    lineHeight: 17,
    textAlign: 'right',
  },
  commentAuthor: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.medium,
    fontSize: 8,
    textAlign: 'right',
    marginTop: 4,
  },
  commentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  deleteComment: {
    color: '#A92C38',
    fontFamily: Fonts.medium,
    fontSize: 8,
  },
  noComments: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 10,
    textAlign: 'right',
    marginBottom: 9,
  },
  commentComposer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 6,
  },
  commentInput: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 11,
    paddingHorizontal: 10,
    color: schoolColors.text,
    backgroundColor: '#ffffff',
    fontFamily: Fonts.regular,
    fontSize: 10,
  },
  sendButton: {
    minHeight: 38,
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: schoolColors.primary,
    paddingHorizontal: 12,
  },
  sendButtonText: {
    color: '#ffffff',
    fontFamily: Fonts.semiBold,
    fontSize: 9,
  },
  dimmed: {
    opacity: 0.6,
  },
  error: {
    color: '#A92C38',
    fontFamily: Fonts.regular,
    fontSize: 10,
    textAlign: 'right',
    marginTop: 7,
  },
});
