import type {
  Lesson,
  LessonProgress,
  SchoolComment,
  SchoolPost,
  Subject,
  TeacherDirectoryEntry,
} from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';

export type FeedPost = {
  post: SchoolPost;
  authorName: string;
  subjectName: string | null;
  lessonTitle: string | null;
  videoUrl: string | null;
};

export async function loadSubjects() {
  const { data, error } = await requireSupabase()
    .from('subjects')
    .select('*')
    .eq('is_published', true)
    .order('name');

  if (error) throw error;
  return data satisfies Subject[];
}

export async function loadLessons() {
  const { data, error } = await requireSupabase()
    .from('lessons')
    .select('*')
    .eq('is_published', true)
    .order('term')
    .order('order_no');

  if (error) throw error;
  return data satisfies Lesson[];
}

export async function loadProgress(studentId: string) {
  const { data, error } = await requireSupabase()
    .from('lesson_progress')
    .select('*')
    .eq('student_id', studentId);

  if (error) throw error;
  return data satisfies LessonProgress[];
}

export async function loadPublishedPosts(): Promise<FeedPost[]> {
  const client = requireSupabase();
  const { data: posts, error } = await client
    .from('posts')
    .select('*')
    .eq('is_published', true)
    .order('created_at', { ascending: false })
    .limit(40);

  if (error) throw error;
  if (!posts.length) return [];

  const authorIds = [...new Set(posts.map((post) => post.author_id))];
  const subjectIds = [...new Set(posts.flatMap((post) => (post.subject_id ? [post.subject_id] : [])))];
  const lessonIds = [...new Set(posts.flatMap((post) => (post.lesson_id ? [post.lesson_id] : [])))];

  const [authorsResult, subjectsResult, lessonsResult] = await Promise.all([
    client.from('profiles').select('id, full_name').in('id', authorIds),
    subjectIds.length
      ? client.from('subjects').select('id, name').in('id', subjectIds)
      : Promise.resolve({ data: [], error: null }),
    lessonIds.length
      ? client.from('lessons').select('id, title').in('id', lessonIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (authorsResult.error) throw authorsResult.error;
  if (subjectsResult.error) throw subjectsResult.error;
  if (lessonsResult.error) throw lessonsResult.error;

  const authors = new Map((authorsResult.data ?? []).map((author) => [author.id, author.full_name]));
  const subjects = new Map((subjectsResult.data ?? []).map((subject) => [subject.id, subject.name]));
  const lessons = new Map((lessonsResult.data ?? []).map((lesson) => [lesson.id, lesson.title]));

  return Promise.all(
    posts.map(async (post) => {
      let videoUrl: string | null = null;
      if (post.video_path) {
        const { data, error: signedUrlError } = await client.storage
          .from('school-media')
          .createSignedUrl(post.video_path, 3600);
        if (signedUrlError) throw signedUrlError;
        videoUrl = data.signedUrl;
      }

      return {
        post,
        authorName: authors.get(post.author_id) ?? 'معلم',
        subjectName: post.subject_id ? (subjects.get(post.subject_id) ?? null) : null,
        lessonTitle: post.lesson_id ? (lessons.get(post.lesson_id) ?? null) : null,
        videoUrl,
      };
    }),
  );
}

export async function loadComments(postId: string) {
  const { data, error } = await requireSupabase()
    .from('comments')
    .select('*')
    .eq('post_id', postId)
    .order('created_at');

  if (error) throw error;
  return data satisfies SchoolComment[];
}

export async function loadTeachers() {
  const { data, error } = await requireSupabase()
    .from('teacher_directory')
    .select('*')
    .order('full_name');

  if (error) throw error;
  return data satisfies TeacherDirectoryEntry[];
}
