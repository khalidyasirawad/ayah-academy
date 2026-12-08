import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { LoadingState, Notice, Panel, SchoolHeader, SchoolScreen, schoolColors } from '@/components/school-ui';
import { Fonts } from '@/constants/theme';
import type {
  Conversation,
  Profile,
  SchoolMessage,
  TeacherDirectoryEntry,
} from '@/lib/database.types';
import { errorMessage, requireSupabase, supabase } from '@/lib/supabase';
import { loadTeachers } from '@/lib/school-data';
import { useAuth } from '@/providers/auth-provider';

export default function TeachersScreen() {
  const { profile } = useAuth();
  const [teachers, setTeachers] = useState<TeacherDirectoryEntry[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [activeName, setActiveName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refreshDirectory = useCallback(async () => {
    if (!profile) return;
    setError('');
    try {
      const client = requireSupabase();
      const [teacherRows, conversationResult] = await Promise.all([
        profile.role === 'student' ? loadTeachers() : Promise.resolve([]),
        client.from('conversations').select('*').order('updated_at', { ascending: false }),
      ]);
      if (conversationResult.error) throw conversationResult.error;
      const conversationRows = conversationResult.data;
      const otherIds = [
        ...new Set(
          conversationRows.map((conversation) =>
            profile.role === 'student' ? conversation.teacher_id : conversation.student_id,
          ),
        ),
      ];
      const profileResult =
        otherIds.length > 0
          ? await client.from('profiles').select('*').in('id', otherIds)
          : { data: [], error: null };
      if (profileResult.error) throw profileResult.error;
      setTeachers(teacherRows);
      setConversations(conversationRows);
      setProfiles(profileResult.data ?? []);
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    const timer = setTimeout(() => void refreshDirectory(), 0);
    return () => clearTimeout(timer);
  }, [refreshDirectory]);

  async function openConversation(teacher: TeacherDirectoryEntry) {
    if (!profile || profile.role !== 'student') return;
    setError('');
    const client = requireSupabase();
    try {
      let conversation = conversations.find(
        (entry) => entry.student_id === profile.id && entry.teacher_id === teacher.id,
      );
      if (!conversation) {
        const { data: created, error: createError } = await client
          .from('conversations')
          .insert({ student_id: profile.id, teacher_id: teacher.id })
          .select('*')
          .single();
        if (createError?.code === '23505') {
          const { data: existing, error: lookupError } = await client
            .from('conversations')
            .select('*')
            .eq('student_id', profile.id)
            .eq('teacher_id', teacher.id)
            .single();
          if (lookupError) throw lookupError;
          conversation = existing;
        } else if (createError) {
          throw createError;
        } else {
          conversation = created;
        }
      }
      setActiveName(teacher.full_name);
      setActiveConversation(conversation);
      void refreshDirectory();
    } catch (openError) {
      setError(errorMessage(openError));
    }
  }

  function openExistingConversation(conversation: Conversation) {
    const otherId = profile?.role === 'student' ? conversation.teacher_id : conversation.student_id;
    const contact = profiles.find((entry) => entry.id === otherId);
    setActiveName(contact?.full_name ?? 'محادثة المدرسة');
    setActiveConversation(conversation);
  }

  return (
    <SchoolScreen>
      <SchoolHeader
        title={activeConversation ? activeName : 'المعلمون والتواصل'}
        subtitle={
          activeConversation
            ? 'مراسلة خاصة بين الطالب والمعلم.'
            : 'تعرّف على معلمي المدرسة وتواصل معهم بأمان.'
        }
      />
      {error ? <Notice message={error} /> : null}
      {activeConversation ? (
        <ConversationView
          conversation={activeConversation}
          onBack={() => setActiveConversation(null)}
        />
      ) : loading ? (
        <LoadingState label="جارٍ تحميل جهات التواصل…" />
      ) : profile?.role === 'student' ? (
        <>
          {teachers.length === 0 ? (
            <Panel>
              <Text style={styles.emptyTitle}>دليل المعلمين غير متاح بعد</Text>
              <Text style={styles.emptyText}>ستظهر هنا حسابات المعلمين المعتمدة من إدارة المدرسة.</Text>
            </Panel>
          ) : null}
          {teachers.map((teacher) => (
            <Pressable
              key={teacher.id}
              accessibilityRole="button"
              onPress={() => void openConversation(teacher)}
              style={({ pressed }) => [styles.contact, pressed && styles.pressed]}>
              <View style={styles.contactIcon}>
                <Text style={styles.contactIconText}>{teacher.full_name.charAt(0)}</Text>
              </View>
              <View style={styles.contactInfo}>
                <Text style={styles.contactName}>{teacher.full_name}</Text>
                <Text style={styles.contactEmail}>{teacher.subject}</Text>
                <Text style={styles.contactEmail}>{teacher.work_email}</Text>
              </View>
              <Text style={styles.chatIcon}>✉</Text>
            </Pressable>
          ))}
          {conversations.length > 0 ? (
            <>
              <Text style={styles.sectionTitle}>محادثاتي</Text>
              {conversations.map((conversation) => {
                const contact = profiles.find((entry) => entry.id === conversation.teacher_id);
                return (
                  <Pressable
                    key={conversation.id}
                    onPress={() => openExistingConversation(conversation)}
                    style={styles.conversationRow}>
                    <Text style={styles.conversationArrow}>‹</Text>
                    <Text style={styles.conversationName}>{contact?.full_name ?? 'المعلم'}</Text>
                  </Pressable>
                );
              })}
            </>
          ) : null}
        </>
      ) : (
        <>
          <Text style={styles.sectionTitle}>رسائل الطلاب</Text>
          {conversations.length === 0 ? (
            <Panel>
              <Text style={styles.emptyTitle}>لا توجد محادثات بعد</Text>
              <Text style={styles.emptyText}>ستظهر هنا رسائل الطلاب الذين تواصلوا معك.</Text>
            </Panel>
          ) : null}
          {conversations.map((conversation) => {
            const contact = profiles.find((entry) => entry.id === conversation.student_id);
            return (
              <Pressable
                key={conversation.id}
                onPress={() => openExistingConversation(conversation)}
                style={styles.contact}>
                <View style={styles.contactIcon}>
                  <Text style={styles.contactIconText}>{contact?.full_name.charAt(0) ?? 'ط'}</Text>
                </View>
                <View style={styles.contactInfo}>
                  <Text style={styles.contactName}>{contact?.full_name ?? 'طالب'}</Text>
                  <Text style={styles.contactEmail}>فتح المحادثة</Text>
                </View>
                <Text style={styles.chatIcon}>✉</Text>
              </Pressable>
            );
          })}
        </>
      )}
    </SchoolScreen>
  );
}

function ConversationView({
  conversation,
  onBack,
}: {
  conversation: Conversation;
  onBack: () => void;
}) {
  const { profile } = useAuth();
  const [messages, setMessages] = useState<SchoolMessage[]>([]);
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const refreshMessages = useCallback(async () => {
    try {
      const { data, error: queryError } = await requireSupabase()
        .from('messages')
        .select('*')
        .eq('conversation_id', conversation.id)
        .order('created_at', { ascending: true })
        .limit(200);
      if (queryError) throw queryError;
      setMessages(data);
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [conversation.id]);

  useEffect(() => {
    const timer = setTimeout(() => void refreshMessages(), 0);
    const client = supabase;
    if (!client) return () => clearTimeout(timer);
    const channel = client
      .channel(`school-chat-${conversation.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversation.id}`,
        },
        () => void refreshMessages(),
      )
      .subscribe();

    return () => {
      clearTimeout(timer);
      void client.removeChannel(channel);
    };
  }, [conversation.id, refreshMessages]);

  async function sendMessage() {
    const message = body.trim();
    if (!message || !profile) return;
    setSending(true);
    setError('');
    try {
      const { error: sendError } = await requireSupabase().from('messages').insert({
        conversation_id: conversation.id,
        sender_id: profile.id,
        body: message,
      });
      if (sendError) throw sendError;
      setBody('');
      await refreshMessages();
    } catch (sendError) {
      setError(errorMessage(sendError));
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={styles.chatWrap}>
      <Pressable onPress={onBack} style={styles.backButton}>
        <Text style={styles.backText}>‹ العودة إلى القائمة</Text>
      </Pressable>
      {error ? <Notice message={error} /> : null}
      {loading ? (
        <LoadingState label="جارٍ تحميل الرسائل…" />
      ) : (
        <ScrollView style={styles.messageList} contentContainerStyle={styles.messageContent}>
          {messages.length === 0 ? <Text style={styles.emptyText}>ابدأ المحادثة برسالة مناسبة.</Text> : null}
          {messages.map((message) => {
            const ownMessage = message.sender_id === profile?.id;
            return (
              <View
                key={message.id}
                style={[styles.messageBubble, ownMessage ? styles.ownMessage : styles.otherMessage]}>
                <Text style={[styles.messageBody, ownMessage && styles.ownMessageBody]}>
                  {message.body}
                </Text>
                <Text style={[styles.messageTime, ownMessage && styles.ownMessageTime]}>
                  {new Intl.DateTimeFormat('ar', { hour: 'numeric', minute: '2-digit' }).format(
                    new Date(message.created_at),
                  )}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      )}
      <View style={styles.composer}>
        <TextInput
          value={body}
          onChangeText={setBody}
          placeholder="اكتب رسالة…"
          placeholderTextColor={schoolColors.textSecondary}
          style={styles.messageInput}
          textAlign="right"
          maxLength={4000}
          multiline
        />
        <Pressable
          accessibilityRole="button"
          disabled={sending || !body.trim()}
          onPress={() => void sendMessage()}
          style={[styles.sendButton, (sending || !body.trim()) && styles.disabled]}>
          <Text style={styles.sendButtonText}>{sending ? '…' : 'إرسال'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  contact: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    padding: 12,
    marginBottom: 9,
  },
  pressed: {
    opacity: 0.75,
  },
  contactIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: schoolColors.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactIconText: {
    color: schoolColors.primary,
    fontFamily: Fonts.bold,
    fontSize: 15,
  },
  contactInfo: {
    flex: 1,
    marginHorizontal: 10,
  },
  contactName: {
    color: schoolColors.text,
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    textAlign: 'right',
  },
  contactEmail: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 9,
    textAlign: 'right',
    marginTop: 2,
  },
  chatIcon: {
    color: schoolColors.accent,
    fontSize: 17,
  },
  sectionTitle: {
    color: schoolColors.text,
    fontFamily: Fonts.bold,
    fontSize: 15,
    textAlign: 'right',
    marginTop: 17,
    marginBottom: 9,
  },
  conversationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: schoolColors.border,
    paddingVertical: 12,
  },
  conversationName: {
    color: schoolColors.text,
    fontFamily: Fonts.medium,
    fontSize: 11,
  },
  conversationArrow: {
    color: schoolColors.accent,
    fontSize: 17,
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
  chatWrap: {
    minHeight: 440,
  },
  backButton: {
    alignSelf: 'flex-start',
    marginBottom: 10,
  },
  backText: {
    color: schoolColors.accent,
    fontFamily: Fonts.medium,
    fontSize: 10,
  },
  messageList: {
    maxHeight: 410,
    minHeight: 230,
  },
  messageContent: {
    paddingVertical: 8,
    gap: 8,
  },
  messageBubble: {
    maxWidth: '84%',
    borderRadius: 13,
    padding: 10,
  },
  ownMessage: {
    alignSelf: 'flex-start',
    backgroundColor: schoolColors.primary,
  },
  otherMessage: {
    alignSelf: 'flex-end',
    backgroundColor: schoolColors.blueTint,
  },
  messageBody: {
    color: schoolColors.text,
    fontFamily: Fonts.regular,
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'right',
  },
  ownMessageBody: {
    color: '#ffffff',
  },
  messageTime: {
    color: schoolColors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 8,
    textAlign: 'left',
    marginTop: 4,
  },
  ownMessageTime: {
    color: '#D5E4F2',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: schoolColors.border,
    paddingTop: 10,
    marginTop: 9,
  },
  messageInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: schoolColors.border,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    color: schoolColors.text,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontFamily: Fonts.regular,
    fontSize: 10,
  },
  sendButton: {
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: schoolColors.primary,
    paddingHorizontal: 12,
  },
  sendButtonText: {
    color: '#ffffff',
    fontFamily: Fonts.semiBold,
    fontSize: 9,
  },
  disabled: {
    opacity: 0.55,
  },
});
