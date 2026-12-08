create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null,
  role text not null default 'student' check (role in ('student', 'teacher', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  grade_level text not null check (char_length(btrim(grade_level)) between 1 and 80),
  curriculum_year integer not null check (curriculum_year between 2000 and 2100),
  created_by uuid not null references public.profiles (id) on delete restrict,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  unique (grade_level, curriculum_year, name)
);

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  term smallint not null check (term between 1 and 3),
  unit_title text not null check (char_length(btrim(unit_title)) between 1 and 160),
  title text not null check (char_length(btrim(title)) between 1 and 180),
  description text not null default '',
  order_no integer not null default 1 check (order_no > 0),
  duration_minutes integer check (duration_minutes is null or duration_minutes between 1 and 600),
  created_by uuid not null references public.profiles (id) on delete restrict,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  unique (subject_id, term, order_no)
);

create table if not exists public.lesson_progress (
  student_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed')),
  updated_at timestamptz not null default now(),
  primary key (student_id, lesson_id)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete restrict,
  post_type text not null check (post_type in ('news', 'video')),
  title text not null check (char_length(btrim(title)) between 1 and 180),
  body text not null default '' check (char_length(body) <= 10000),
  subject_id uuid references public.subjects (id) on delete set null,
  lesson_id uuid references public.lessons (id) on delete set null,
  video_path text,
  video_mime_type text,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint posts_video_fields_match_type check (
    (post_type = 'video' and video_path is not null and video_mime_type like 'video/%')
    or (post_type = 'news' and video_path is null and video_mime_type is null)
  )
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, teacher_id),
  check (student_id <> teacher_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists lessons_subject_order_idx
  on public.lessons (subject_id, term, order_no);
create index if not exists posts_feed_idx
  on public.posts (created_at desc) where is_published;
create index if not exists posts_subject_lesson_idx
  on public.posts (subject_id, lesson_id) where is_published;
create index if not exists comments_post_created_idx
  on public.comments (post_id, created_at);
create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at);

create or replace function public.touch_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists touch_conversation_after_message on public.messages;
create trigger touch_conversation_after_message
  after insert on public.messages
  for each row execute function public.touch_conversation_on_message();

create or replace function public.has_role(_user_id uuid, _roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = _user_id
      and role = any (_roles)
  );
$$;

create or replace function public.handle_new_school_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      split_part(coalesce(new.email, 'student'), '@', 1)
    ),
    'student'
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = excluded.full_name;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_school_profile on auth.users;
create trigger on_auth_user_created_school_profile
  after insert on auth.users
  for each row execute function public.handle_new_school_user();

create or replace function public.is_conversation_member(_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversations
    where id = _conversation_id
      and (student_id = (select auth.uid()) or teacher_id = (select auth.uid()))
  );
$$;

revoke all on function public.has_role(uuid, text[]) from public, anon;
revoke all on function public.is_conversation_member(uuid) from public, anon;
grant execute on function public.has_role(uuid, text[]) to authenticated;
grant execute on function public.is_conversation_member(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

revoke all on public.profiles, public.subjects, public.lessons, public.lesson_progress,
  public.posts, public.comments, public.conversations, public.messages from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.subjects, public.lessons to authenticated;
grant select, insert, update on public.lesson_progress to authenticated;
grant select, insert, update, delete on public.posts, public.comments to authenticated;
grant select, insert on public.conversations to authenticated;
grant select, insert on public.messages to authenticated;

create policy "Users can view their own profile and teacher directory"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or role = 'teacher'
    or (select public.has_role((select auth.uid()), array['admin']))
    or (
      role = 'student'
      and exists (
        select 1
        from public.conversations
        where conversations.student_id = profiles.id
          and conversations.teacher_id = (select auth.uid())
      )
    )
  );

create policy "Users can update their own display name"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Signed-in users can read published subjects"
  on public.subjects for select to authenticated
  using (
    is_published
    or created_by = (select auth.uid())
    or (select public.has_role((select auth.uid()), array['admin']))
  );

create policy "Teachers can add subjects"
  on public.subjects for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

create policy "Teachers can update their subjects"
  on public.subjects for update to authenticated
  using (
    created_by = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  )
  with check (
    created_by = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

create policy "Teachers can delete their subjects"
  on public.subjects for delete to authenticated
  using (
    created_by = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

create policy "Signed-in users can read published lessons"
  on public.lessons for select to authenticated
  using (
    is_published
    or created_by = (select auth.uid())
    or (select public.has_role((select auth.uid()), array['admin']))
  );

create policy "Teachers can add lessons"
  on public.lessons for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

create policy "Teachers can update their lessons"
  on public.lessons for update to authenticated
  using (
    created_by = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  )
  with check (
    created_by = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

create policy "Teachers can delete their lessons"
  on public.lessons for delete to authenticated
  using (
    created_by = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

create policy "Students can view their own lesson progress"
  on public.lesson_progress for select to authenticated
  using (
    student_id = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['student']))
  );

create policy "Students can record their own lesson progress"
  on public.lesson_progress for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['student']))
  );

create policy "Students can update their own lesson progress"
  on public.lesson_progress for update to authenticated
  using (
    student_id = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['student']))
  )
  with check (
    student_id = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['student']))
  );

create policy "Users can read published posts and their own drafts"
  on public.posts for select to authenticated
  using (
    is_published
    or author_id = (select auth.uid())
    or (select public.has_role((select auth.uid()), array['admin']))
  );

create policy "Teachers can publish posts"
  on public.posts for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

create policy "Teachers can update their posts"
  on public.posts for update to authenticated
  using (
    author_id = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  )
  with check (
    author_id = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

create policy "Teachers can delete their posts"
  on public.posts for delete to authenticated
  using (
    author_id = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

create policy "Users can view comments on visible posts"
  on public.comments for select to authenticated
  using (
    exists (
      select 1 from public.posts
      where posts.id = comments.post_id
        and (posts.is_published or posts.author_id = (select auth.uid()))
    )
  );

create policy "Signed-in users can comment on published posts"
  on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['student', 'teacher', 'admin']))
    and exists (
      select 1 from public.posts
      where posts.id = comments.post_id and posts.is_published
    )
  );

create policy "Authors can delete their comments"
  on public.comments for delete to authenticated
  using (author_id = (select auth.uid()));

create policy "Conversation participants can read conversations"
  on public.conversations for select to authenticated
  using (
    student_id = (select auth.uid())
    or teacher_id = (select auth.uid())
    or (select public.has_role((select auth.uid()), array['admin']))
  );

create policy "Students can start a conversation with a teacher"
  on public.conversations for insert to authenticated
  with check (
    (
      student_id = (select auth.uid())
      and (select public.has_role(teacher_id, array['teacher']))
      and (select public.has_role((select auth.uid()), array['student']))
    )
    or (
      teacher_id = (select auth.uid())
      and (select public.has_role(student_id, array['student']))
      and (select public.has_role((select auth.uid()), array['teacher']))
    )
  );

create policy "Conversation participants can read messages"
  on public.messages for select to authenticated
  using (
    (select public.is_conversation_member(conversation_id))
    or (select public.has_role((select auth.uid()), array['admin']))
  );

create policy "Conversation participants can send messages"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and (select public.is_conversation_member(conversation_id))
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'school-media',
  'school-media',
  false,
  52428800,
  array['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Signed-in users can view published lesson videos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'school-media'
    and (
      (
        (select public.has_role((select auth.uid()), array['teacher', 'admin']))
        and (storage.foldername(name))[1] = (select auth.uid())::text
      )
      or exists (
        select 1 from public.posts
        where posts.video_path = storage.objects.name and posts.is_published
      )
    )
  );

create policy "Teachers can upload their lesson videos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'school-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

create policy "Teachers can update their lesson videos"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'school-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  )
  with check (
    bucket_id = 'school-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

create policy "Teachers can delete their lesson videos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'school-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end
$$;
