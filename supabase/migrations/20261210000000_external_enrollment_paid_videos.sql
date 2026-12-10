alter table public.profiles
  add column if not exists institution_type text not null default 'ayah',
  add column if not exists external_state text,
  add column if not exists external_school text,
  add column if not exists grade_level text,
  add column if not exists contact_phone text,
  add column if not exists access_status text not null default 'approved',
  add column if not exists access_reviewed_at timestamptz,
  add column if not exists access_reviewed_by uuid references public.profiles (id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_institution_type_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_institution_type_check
      check (institution_type in ('ayah', 'external'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_access_status_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_access_status_check
      check (access_status in ('pending', 'approved', 'rejected'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_external_details_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_external_details_check
      check (
        institution_type <> 'external'
        or (
          char_length(btrim(coalesce(external_state, ''))) between 2 and 100
          and char_length(btrim(coalesce(external_school, ''))) between 2 and 160
          and char_length(btrim(coalesce(grade_level, ''))) between 1 and 80
          and (
            contact_phone is null
            or char_length(btrim(contact_phone)) between 7 and 25
          )
        )
      );
  end if;
end
$$;

create or replace function public.is_app_access_approved(_user_id uuid)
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
      and access_status = 'approved'
  );
$$;

revoke all on function public.is_app_access_approved(uuid) from public, anon;
grant execute on function public.is_app_access_approved(uuid) to authenticated;

create or replace function public.handle_new_school_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_institution text := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'institution_type'), ''),
    'ayah'
  );
  requested_state text := nullif(btrim(new.raw_user_meta_data ->> 'external_state'), '');
  requested_school text := nullif(btrim(new.raw_user_meta_data ->> 'external_school'), '');
  requested_grade text := nullif(btrim(new.raw_user_meta_data ->> 'grade_level'), '');
  requested_phone text := nullif(btrim(new.raw_user_meta_data ->> 'contact_phone'), '');
  application_subject text := nullif(btrim(new.raw_user_meta_data ->> 'teacher_subject'), '');
  application_email text := lower(nullif(btrim(new.raw_user_meta_data ->> 'teacher_work_email'), ''));
  application_phone text := nullif(btrim(new.raw_user_meta_data ->> 'teacher_phone'), '');
begin
  if requested_institution not in ('ayah', 'external') then
    raise exception 'نوع المؤسسة غير صالح.';
  end if;

  if requested_institution = 'external'
    and (
      char_length(coalesce(requested_state, '')) not between 2 and 100
      or char_length(coalesce(requested_school, '')) not between 2 and 160
      or char_length(coalesce(requested_grade, '')) not between 1 and 80
      or (
        requested_phone is not null
        and char_length(requested_phone) not between 7 and 25
      )
    )
  then
    raise exception 'بيانات طلب الانضمام من مدرسة أخرى غير مكتملة.';
  end if;

  insert into public.profiles (
    id,
    email,
    full_name,
    role,
    institution_type,
    external_state,
    external_school,
    grade_level,
    contact_phone,
    access_status
  )
  values (
    new.id,
    new.email,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      split_part(coalesce(new.email, 'student'), '@', 1)
    ),
    'student',
    requested_institution,
    case when requested_institution = 'external' then requested_state else null end,
    case when requested_institution = 'external' then requested_school else null end,
    requested_grade,
    requested_phone,
    case when requested_institution = 'external' then 'pending' else 'approved' end
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = excluded.full_name;

  if new.raw_user_meta_data ->> 'account_type' = 'teacher'
    and requested_institution = 'ayah'
    and application_subject is not null
    and char_length(application_subject) between 2 and 100
    and application_email is not null
    and char_length(application_email) between 5 and 254
    and application_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
    and application_phone is not null
    and char_length(application_phone) between 7 and 25
  then
    insert into public.teacher_applications (user_id, subject, work_email, phone)
    values (new.id, application_subject, application_email, application_phone)
    on conflict (user_id) do nothing;
  end if;

  return new;
end;
$$;

create or replace function public.review_external_registration(
  _user_id uuid,
  _status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.has_role((select auth.uid()), array['admin'])) then
    raise exception 'هذه العملية متاحة لإدارة التطبيق فقط.'
      using errcode = '42501';
  end if;

  if _status not in ('approved', 'rejected') then
    raise exception 'حالة المراجعة غير صالحة.'
      using errcode = '22023';
  end if;

  update public.profiles
  set access_status = _status,
      access_reviewed_at = now(),
      access_reviewed_by = (select auth.uid())
  where id = _user_id
    and institution_type = 'external'
    and access_status = 'pending';

  if not found then
    raise exception 'لم يُعثر على طلب انضمام معلّق لهذا الحساب.'
      using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.review_external_registration(uuid, text) from public, anon;
grant execute on function public.review_external_registration(uuid, text) to authenticated;

drop policy if exists "Approved app accounts can view profiles" on public.profiles;
create policy "Approved app accounts can view profiles"
  on public.profiles as restrictive for all to authenticated
  using (
    id = (select auth.uid())
    or (select public.is_app_access_approved((select auth.uid())))
  )
  with check (
    id = (select auth.uid())
    or (select public.is_app_access_approved((select auth.uid())))
  );

drop policy if exists "Approved accounts only" on public.subjects;
create policy "Approved accounts only"
  on public.subjects as restrictive for all to authenticated
  using ((select public.is_app_access_approved((select auth.uid()))))
  with check ((select public.is_app_access_approved((select auth.uid()))));

drop policy if exists "Approved accounts only" on public.lessons;
create policy "Approved accounts only"
  on public.lessons as restrictive for all to authenticated
  using ((select public.is_app_access_approved((select auth.uid()))))
  with check ((select public.is_app_access_approved((select auth.uid()))));

drop policy if exists "Approved accounts only" on public.lesson_progress;
create policy "Approved accounts only"
  on public.lesson_progress as restrictive for all to authenticated
  using ((select public.is_app_access_approved((select auth.uid()))))
  with check ((select public.is_app_access_approved((select auth.uid()))));

drop policy if exists "Approved accounts only" on public.posts;
create policy "Approved accounts only"
  on public.posts as restrictive for all to authenticated
  using ((select public.is_app_access_approved((select auth.uid()))))
  with check ((select public.is_app_access_approved((select auth.uid()))));

drop policy if exists "Approved accounts only" on public.comments;
create policy "Approved accounts only"
  on public.comments as restrictive for all to authenticated
  using ((select public.is_app_access_approved((select auth.uid()))))
  with check ((select public.is_app_access_approved((select auth.uid()))));

drop policy if exists "Approved accounts only" on public.conversations;
create policy "Approved accounts only"
  on public.conversations as restrictive for all to authenticated
  using ((select public.is_app_access_approved((select auth.uid()))))
  with check ((select public.is_app_access_approved((select auth.uid()))));

drop policy if exists "Approved accounts only" on public.messages;
create policy "Approved accounts only"
  on public.messages as restrictive for all to authenticated
  using ((select public.is_app_access_approved((select auth.uid()))))
  with check ((select public.is_app_access_approved((select auth.uid()))));

drop policy if exists "Approved accounts only" on public.teacher_applications;
create policy "Approved accounts only"
  on public.teacher_applications as restrictive for all to authenticated
  using ((select public.is_app_access_approved((select auth.uid()))))
  with check ((select public.is_app_access_approved((select auth.uid()))));

drop policy if exists "Approved accounts only" on public.class_schedule_entries;
create policy "Approved accounts only"
  on public.class_schedule_entries as restrictive for all to authenticated
  using ((select public.is_app_access_approved((select auth.uid()))))
  with check ((select public.is_app_access_approved((select auth.uid()))));

create or replace view public.teacher_directory
with (security_barrier = true)
as
select
  profiles.id,
  profiles.full_name,
  coalesce(teacher_applications.subject, 'غير محدد') as subject,
  coalesce(teacher_applications.work_email, profiles.email, 'البريد غير متاح') as work_email
from public.profiles
left join public.teacher_applications
  on teacher_applications.user_id = profiles.id
where profiles.role = 'teacher'
  and (
    teacher_applications.user_id is null
    or teacher_applications.status = 'approved'
  )
  and (select public.is_app_access_approved((select auth.uid())));

create table if not exists public.paid_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 180),
  description text not null default '' check (char_length(description) <= 5000),
  storage_path text not null unique,
  price_amount numeric(10, 2) not null check (price_amount > 0),
  currency text not null default 'SDG' check (char_length(btrim(currency)) between 3 and 8),
  is_published boolean not null default true,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists paid_videos_published_created_idx
  on public.paid_videos (is_published, created_at desc);

alter table public.paid_videos enable row level security;
revoke all on public.paid_videos from anon, authenticated;
grant select, insert, delete on public.paid_videos to authenticated;
grant update (title, description, storage_path, price_amount, currency, is_published, updated_at)
  on public.paid_videos to authenticated;

drop policy if exists "Approved users can view published paid videos" on public.paid_videos;
create policy "Approved users can view published paid videos"
  on public.paid_videos for select to authenticated
  using (
    is_published
    or (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

drop policy if exists "Teachers can manage paid video listings" on public.paid_videos;
create policy "Teachers can manage paid video listings"
  on public.paid_videos for all to authenticated
  using (
    (select public.has_role((select auth.uid()), array['admin']))
    or (
      created_by = (select auth.uid())
      and (select public.has_role((select auth.uid()), array['teacher']))
    )
  )
  with check (
    (select public.has_role((select auth.uid()), array['admin']))
    or (
      created_by = (select auth.uid())
      and (select public.has_role((select auth.uid()), array['teacher']))
    )
  );

drop policy if exists "Approved accounts only" on public.paid_videos;
create policy "Approved accounts only"
  on public.paid_videos as restrictive for all to authenticated
  using ((select public.is_app_access_approved((select auth.uid()))))
  with check ((select public.is_app_access_approved((select auth.uid()))));

create table if not exists public.paid_video_orders (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.paid_videos (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null
);

create index if not exists paid_video_orders_user_created_idx
  on public.paid_video_orders (user_id, created_at desc);
create index if not exists paid_video_orders_pending_idx
  on public.paid_video_orders (status, created_at desc) where status = 'pending';
create unique index if not exists paid_video_orders_one_pending_per_video_user_idx
  on public.paid_video_orders (video_id, user_id) where status = 'pending';

alter table public.paid_video_orders enable row level security;
revoke all on public.paid_video_orders from anon, authenticated;
grant select, insert on public.paid_video_orders to authenticated;
grant update (status, reviewed_at, reviewed_by) on public.paid_video_orders to authenticated;

drop policy if exists "Users can view their paid video orders" on public.paid_video_orders;
create policy "Users can view their paid video orders"
  on public.paid_video_orders for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.has_role((select auth.uid()), array['admin']))
  );

drop policy if exists "Users can request paid video access" on public.paid_video_orders;
create policy "Users can request paid video access"
  on public.paid_video_orders for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1
      from public.paid_videos
      where paid_videos.id = video_id
        and paid_videos.is_published
    )
  );

drop policy if exists "Administrators can review paid video orders" on public.paid_video_orders;
create policy "Administrators can review paid video orders"
  on public.paid_video_orders for update to authenticated
  using ((select public.has_role((select auth.uid()), array['admin'])))
  with check ((select public.has_role((select auth.uid()), array['admin'])));

drop policy if exists "Approved accounts only" on public.paid_video_orders;
create policy "Approved accounts only"
  on public.paid_video_orders as restrictive for all to authenticated
  using ((select public.is_app_access_approved((select auth.uid()))))
  with check ((select public.is_app_access_approved((select auth.uid()))));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'paid-media',
  'paid-media',
  false,
  52428800,
  array['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Paid video access requires approval" on storage.objects;
create policy "Paid video access requires approval"
  on storage.objects as restrictive for all to authenticated
  using ((select public.is_app_access_approved((select auth.uid()))))
  with check ((select public.is_app_access_approved((select auth.uid()))));

drop policy if exists "Authorized users can view paid videos" on storage.objects;
create policy "Authorized users can view paid videos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'paid-media'
    and (
      (select public.has_role((select auth.uid()), array['teacher', 'admin']))
      or exists (
        select 1
        from public.paid_videos
        join public.paid_video_orders
          on paid_video_orders.video_id = paid_videos.id
        where paid_videos.storage_path = storage.objects.name
          and paid_videos.is_published
          and paid_video_orders.user_id = (select auth.uid())
          and paid_video_orders.status = 'approved'
      )
    )
  );

drop policy if exists "Teachers can upload paid videos" on storage.objects;
create policy "Teachers can upload paid videos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'paid-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

drop policy if exists "Teachers can update paid videos" on storage.objects;
create policy "Teachers can update paid videos"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'paid-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  )
  with check (
    bucket_id = 'paid-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );

drop policy if exists "Teachers can delete paid videos" on storage.objects;
create policy "Teachers can delete paid videos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'paid-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.has_role((select auth.uid()), array['teacher', 'admin']))
  );
