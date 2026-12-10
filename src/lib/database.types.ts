export type UserRole = 'student' | 'teacher' | 'admin';
export type ProgressStatus = 'not_started' | 'in_progress' | 'completed';
export type PostType = 'news' | 'video';
export type InstitutionType = 'ayah' | 'external';
export type AccessStatus = 'pending' | 'approved' | 'rejected';
export type PaidVideoOrderStatus = 'pending' | 'approved' | 'rejected';

type TableShape<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Profile = {
  id: string;
  email: string | null;
  full_name: string;
  role: UserRole;
  institution_type: InstitutionType;
  external_state: string | null;
  external_school: string | null;
  grade_level: string | null;
  contact_phone: string | null;
  access_status: AccessStatus;
  access_reviewed_at: string | null;
  access_reviewed_by: string | null;
  created_at: string;
};

export type PaidVideo = {
  id: string;
  title: string;
  description: string;
  storage_path: string;
  price_amount: number;
  currency: string;
  is_published: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type PaidVideoOrder = {
  id: string;
  video_id: string;
  user_id: string;
  status: PaidVideoOrderStatus;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
};

export type Subject = {
  id: string;
  name: string;
  grade_level: string;
  curriculum_year: number;
  created_by: string;
  is_published: boolean;
  created_at: string;
};

export type Lesson = {
  id: string;
  subject_id: string;
  term: number;
  unit_title: string;
  title: string;
  description: string;
  order_no: number;
  duration_minutes: number | null;
  created_by: string;
  is_published: boolean;
  created_at: string;
};

export type LessonProgress = {
  student_id: string;
  lesson_id: string;
  status: ProgressStatus;
  updated_at: string;
};

export type SchoolPost = {
  id: string;
  author_id: string;
  post_type: PostType;
  title: string;
  body: string;
  subject_id: string | null;
  lesson_id: string | null;
  video_path: string | null;
  video_mime_type: string | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
};

export type SchoolComment = {
  id: string;
  post_id: string;
  author_id: string;
  body: string;
  created_at: string;
};

export type Conversation = {
  id: string;
  student_id: string;
  teacher_id: string;
  created_at: string;
  updated_at: string;
};

export type SchoolMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export type TeacherApplication = {
  user_id: string;
  subject: string;
  work_email: string;
  phone: string;
  status: 'pending' | 'approved' | 'rejected';
  submitted_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
};

export type TeacherDirectoryEntry = Pick<Profile, 'id' | 'full_name'> &
  Pick<TeacherApplication, 'subject' | 'work_email'>;

export type ClassScheduleEntry = {
  id: string;
  grade_level: string;
  weekday: number;
  starts_at: string;
  ends_at: string;
  subject: string;
  teacher_id: string | null;
  room: string;
  is_published: boolean;
  created_by: string;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: TableShape<
        Profile,
        Pick<Profile, 'id' | 'full_name'> &
          Partial<
            Pick<
              Profile,
              | 'email'
              | 'role'
              | 'institution_type'
              | 'external_state'
              | 'external_school'
              | 'grade_level'
              | 'contact_phone'
              | 'access_status'
              | 'access_reviewed_at'
              | 'access_reviewed_by'
              | 'created_at'
            >
          >
      >;
      paid_videos: TableShape<
        PaidVideo,
        Pick<PaidVideo, 'title' | 'storage_path' | 'price_amount' | 'created_by'> &
          Partial<
            Pick<
              PaidVideo,
              'id' | 'description' | 'currency' | 'is_published' | 'created_at' | 'updated_at'
            >
          >
      >;
      paid_video_orders: TableShape<
        PaidVideoOrder,
        Pick<PaidVideoOrder, 'video_id' | 'user_id'> &
          Partial<
            Pick<PaidVideoOrder, 'id' | 'status' | 'created_at' | 'reviewed_at' | 'reviewed_by'>
          >
      >;
      subjects: TableShape<
        Subject,
        Pick<Subject, 'name' | 'grade_level' | 'curriculum_year' | 'created_by'> &
          Partial<Pick<Subject, 'id' | 'is_published' | 'created_at'>>
      >;
      lessons: TableShape<
        Lesson,
        Pick<
          Lesson,
          'subject_id' | 'term' | 'unit_title' | 'title' | 'created_by'
        > &
          Partial<
            Pick<
              Lesson,
              'id' | 'description' | 'order_no' | 'duration_minutes' | 'is_published' | 'created_at'
            >
          >
      >;
      lesson_progress: TableShape<
        LessonProgress,
        Pick<LessonProgress, 'student_id' | 'lesson_id'> &
          Partial<Pick<LessonProgress, 'status' | 'updated_at'>>
      >;
      posts: TableShape<
        SchoolPost,
        Pick<SchoolPost, 'author_id' | 'post_type' | 'title'> &
          Partial<
            Pick<
              SchoolPost,
              | 'id'
              | 'body'
              | 'subject_id'
              | 'lesson_id'
              | 'video_path'
              | 'video_mime_type'
              | 'is_published'
              | 'created_at'
              | 'updated_at'
            >
          >
      >;
      comments: TableShape<
        SchoolComment,
        Pick<SchoolComment, 'post_id' | 'author_id' | 'body'> &
          Partial<Pick<SchoolComment, 'id' | 'created_at'>>
      >;
      conversations: TableShape<
        Conversation,
        Pick<Conversation, 'student_id' | 'teacher_id'> &
          Partial<Pick<Conversation, 'id' | 'created_at' | 'updated_at'>>
      >;
      messages: TableShape<
        SchoolMessage,
        Pick<SchoolMessage, 'conversation_id' | 'sender_id' | 'body'> &
          Partial<Pick<SchoolMessage, 'id' | 'created_at'>>
      >;
      teacher_applications: TableShape<
        TeacherApplication,
        Pick<TeacherApplication, 'user_id' | 'subject' | 'work_email' | 'phone'> &
          Partial<
            Pick<TeacherApplication, 'status' | 'submitted_at' | 'reviewed_at' | 'reviewed_by'>
          >
      >;
      class_schedule_entries: TableShape<
        ClassScheduleEntry,
        Pick<
          ClassScheduleEntry,
          'grade_level' | 'weekday' | 'starts_at' | 'ends_at' | 'subject' | 'created_by'
        > &
          Partial<
            Pick<
              ClassScheduleEntry,
              'id' | 'teacher_id' | 'room' | 'is_published' | 'created_at'
            >
          >
      >;
    };
    Views: {
      teacher_directory: {
        Row: TeacherDirectoryEntry;
        Relationships: [];
      };
    };
    Functions: {
      has_role: {
        Args: { _user_id: string; _roles: string[] };
        Returns: boolean;
      };
      is_conversation_member: {
        Args: { _conversation_id: string };
        Returns: boolean;
      };
      review_external_registration: {
        Args: { _user_id: string; _status: 'approved' | 'rejected' };
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
