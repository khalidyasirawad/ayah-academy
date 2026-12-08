create table if not exists public.class_schedule_entries (
  id uuid primary key default gen_random_uuid(),
  grade_level text not null check (char_length(btrim(grade_level)) between 1 and 80),
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  subject text not null check (char_length(btrim(subject)) between 1 and 120),
  teacher_id uuid references public.profiles (id) on delete set null,
  room text not null default '' check (char_length(room) <= 80),
  is_published boolean not null default true,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index if not exists class_schedule_grade_day_time_idx
  on public.class_schedule_entries (grade_level, weekday, starts_at);

alter table public.class_schedule_entries enable row level security;
revoke all on public.class_schedule_entries from anon, authenticated;
grant select, insert, update, delete on public.class_schedule_entries to authenticated;
revoke update on public.class_schedule_entries from authenticated;
grant update (
  grade_level, weekday, starts_at, ends_at, subject, teacher_id, room, is_published
) on public.class_schedule_entries to authenticated;

create policy "Users can view published class schedules"
  on public.class_schedule_entries for select to authenticated
  using (
    is_published
    or (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

create policy "Teachers can create class schedules"
  on public.class_schedule_entries for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

create policy "Teachers can manage class schedules"
  on public.class_schedule_entries for update to authenticated
  using ((select public.has_role((select auth.uid()), array['teacher', 'admin'])))
  with check ((select public.has_role((select auth.uid()), array['teacher', 'admin'])));

create policy "Teachers can delete class schedules"
  on public.class_schedule_entries for delete to authenticated
  using ((select public.has_role((select auth.uid()), array['teacher', 'admin'])));

drop policy if exists "Signed-in users can read published subjects" on public.subjects;
drop policy if exists "Teachers can update their subjects" on public.subjects;
drop policy if exists "Teachers can delete their subjects" on public.subjects;
create policy "Signed-in users can read published subjects"
  on public.subjects for select to authenticated
  using (
    is_published
    or created_by = (select auth.uid())
    or (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );
create policy "Teachers can update all subjects"
  on public.subjects for update to authenticated
  using ((select public.has_role((select auth.uid()), array['teacher', 'admin'])))
  with check ((select public.has_role((select auth.uid()), array['teacher', 'admin'])));
create policy "Teachers can delete all subjects"
  on public.subjects for delete to authenticated
  using ((select public.has_role((select auth.uid()), array['teacher', 'admin'])));

drop policy if exists "Signed-in users can read published lessons" on public.lessons;
drop policy if exists "Teachers can update their lessons" on public.lessons;
drop policy if exists "Teachers can delete their lessons" on public.lessons;
create policy "Signed-in users can read published lessons"
  on public.lessons for select to authenticated
  using (
    is_published
    or created_by = (select auth.uid())
    or (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );
create policy "Teachers can update all lessons"
  on public.lessons for update to authenticated
  using ((select public.has_role((select auth.uid()), array['teacher', 'admin'])))
  with check ((select public.has_role((select auth.uid()), array['teacher', 'admin'])));
create policy "Teachers can delete all lessons"
  on public.lessons for delete to authenticated
  using ((select public.has_role((select auth.uid()), array['teacher', 'admin'])));

revoke update on public.subjects, public.lessons, public.posts, public.comments from authenticated;
grant update (name, grade_level, curriculum_year, is_published)
  on public.subjects to authenticated;
grant update (
  subject_id, term, unit_title, title, description, order_no, duration_minutes, is_published
) on public.lessons to authenticated;
grant update (
  post_type, title, body, subject_id, lesson_id, video_path, video_mime_type, is_published, updated_at
) on public.posts to authenticated;

drop policy if exists "Users can read published posts and their own drafts" on public.posts;
drop policy if exists "Teachers can update their posts" on public.posts;
drop policy if exists "Teachers can delete their posts" on public.posts;
create policy "Users can read published posts and staff drafts"
  on public.posts for select to authenticated
  using (
    is_published
    or author_id = (select auth.uid())
    or (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );
create policy "Teachers can manage all posts"
  on public.posts for update to authenticated
  using ((select public.has_role((select auth.uid()), array['teacher', 'admin'])))
  with check ((select public.has_role((select auth.uid()), array['teacher', 'admin'])));
create policy "Teachers can delete all posts"
  on public.posts for delete to authenticated
  using ((select public.has_role((select auth.uid()), array['teacher', 'admin'])));

drop policy if exists "Authors can delete their comments" on public.comments;
create policy "Authors and teachers can delete comments"
  on public.comments for delete to authenticated
  using (
    author_id = (select auth.uid())
    or (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

drop policy if exists "Signed-in users can view published lesson videos" on storage.objects;
drop policy if exists "Teachers can upload their lesson videos" on storage.objects;
drop policy if exists "Teachers can update their lesson videos" on storage.objects;
drop policy if exists "Teachers can delete their lesson videos" on storage.objects;
create policy "Signed-in users can view school videos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'school-media'
    and (
      (select public.has_role((select auth.uid()), array['teacher', 'admin']))
      or exists (
        select 1
        from public.posts
        where posts.video_path = storage.objects.name
          and posts.is_published
      )
    )
  );
create policy "Teachers can upload school videos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'school-media'
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );
create policy "Teachers can update school videos"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'school-media'
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  )
  with check (
    bucket_id = 'school-media'
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );
create policy "Teachers can delete school videos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'school-media'
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );
