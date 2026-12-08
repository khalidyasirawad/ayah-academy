create table if not exists public.teacher_applications (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  subject text not null check (char_length(btrim(subject)) between 2 and 100),
  work_email text not null check (
    char_length(btrim(work_email)) between 5 and 254
    and work_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
  ),
  phone text not null check (char_length(btrim(phone)) between 7 and 25),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null
);

create index if not exists teacher_applications_status_idx
  on public.teacher_applications (status, submitted_at desc);

alter table public.teacher_applications enable row level security;
revoke all on public.teacher_applications from anon, authenticated;
grant select on public.teacher_applications to authenticated;
grant update (status, reviewed_at, reviewed_by) on public.teacher_applications to authenticated;

create policy "Applicants and administrators can view teacher applications"
  on public.teacher_applications for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.has_role((select auth.uid()), array['admin']))
  );

create policy "Administrators can review teacher applications"
  on public.teacher_applications for update to authenticated
  using ((select public.has_role((select auth.uid()), array['admin'])))
  with check ((select public.has_role((select auth.uid()), array['admin'])));

create or replace function public.handle_new_school_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  application_subject text := nullif(btrim(new.raw_user_meta_data ->> 'teacher_subject'), '');
  application_email text := lower(nullif(btrim(new.raw_user_meta_data ->> 'teacher_work_email'), ''));
  application_phone text := nullif(btrim(new.raw_user_meta_data ->> 'teacher_phone'), '');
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

  if new.raw_user_meta_data ->> 'account_type' = 'teacher'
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
  );

grant select on public.teacher_directory to authenticated;
