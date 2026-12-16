-- This clinic is independent of the existing construction project.
create table public.clinic_receptionists (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.clinic_receptionists enable row level security;
revoke all on public.clinic_receptionists from public, anon, authenticated;

create function public.is_clinic_receptionist()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.clinic_receptionists
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_clinic_receptionist() from public, anon;
grant execute on function public.is_clinic_receptionist() to authenticated;

create table public.clinic_doctor (
  id boolean primary key default true check (id),
  break_started_at timestamptz,
  break_expected_end_at timestamptz,
  check (
    (break_started_at is null and break_expected_end_at is null)
    or (break_started_at is not null and break_expected_end_at is not null
      and break_expected_end_at > break_started_at)
  )
);

insert into public.clinic_doctor (id) values (true);

create table public.clinic_patients (
  id uuid primary key default gen_random_uuid(),
  clinic_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  code text not null check (code ~ '^[A-Z0-9]{3}$'),
  name text not null check (length(btrim(name)) between 1 and 120),
  phone text not null check (length(btrim(phone)) between 1 and 30),
  priority text not null default 'normal'
    check (priority in ('emergency', 'priority', 'normal')),
  status text not null default 'waiting'
    check (status in ('waiting', 'serving', 'skipped', 'completed')),
  queue_order bigint not null,
  checked_in_at timestamptz,
  consultation_started_at timestamptz,
  consultation_paused_ms bigint not null default 0 check (consultation_paused_ms >= 0),
  consultation_completed_at timestamptz,
  status_secret_hash bytea not null unique check (octet_length(status_secret_hash) = 32),
  estimated_at timestamptz,
  estimate_updated_at timestamptz,
  created_at timestamptz not null default now(),
  unique (clinic_date, code),
  check ((estimated_at is null) = (estimate_updated_at is null)),
  check (status <> 'serving' or (checked_in_at is not null and consultation_started_at is not null)),
  check (status <> 'completed' or (
    consultation_started_at is not null
    and consultation_completed_at is not null
    and consultation_completed_at > consultation_started_at
  ))
);

create unique index clinic_one_patient_serving
  on public.clinic_patients ((true)) where status = 'serving';
create index clinic_waiting_order
  on public.clinic_patients (clinic_date, queue_order, created_at, id)
  where status = 'waiting';

alter table public.clinic_doctor enable row level security;
alter table public.clinic_patients enable row level security;
revoke all on public.clinic_doctor, public.clinic_patients from public, anon, authenticated;
grant select, update on public.clinic_doctor to authenticated;
grant select, insert, update, delete on public.clinic_patients to authenticated;

create policy "Receptionists can read the doctor"
  on public.clinic_doctor for select to authenticated
  using ((select public.is_clinic_receptionist()));
create policy "Receptionists can update the doctor"
  on public.clinic_doctor for update to authenticated
  using ((select public.is_clinic_receptionist()))
  with check ((select public.is_clinic_receptionist()));
create policy "Receptionists can read patients"
  on public.clinic_patients for select to authenticated
  using ((select public.is_clinic_receptionist()));
create policy "Receptionists can add patients"
  on public.clinic_patients for insert to authenticated
  with check ((select public.is_clinic_receptionist()));
create policy "Receptionists can update patients"
  on public.clinic_patients for update to authenticated
  using ((select public.is_clinic_receptionist()))
  with check ((select public.is_clinic_receptionist()));
create policy "Receptionists can delete patients"
  on public.clinic_patients for delete to authenticated
  using ((select public.is_clinic_receptionist()));

-- This is the only anonymous read: a 256-bit bearer secret yields only the
-- patient's published estimate. Base tables remain inaccessible to the public.
create function public.clinic_patient_estimate(secret text)
returns table (estimated_at timestamptz, estimate_updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select case when d.break_started_at is not null and d.break_expected_end_at <= now()
         then null else p.estimated_at end,
         p.estimate_updated_at
  from public.clinic_patients as p
  cross join public.clinic_doctor as d
  where secret ~ '^[0-9a-f]{64}$'
    and p.status_secret_hash = pg_catalog.sha256(pg_catalog.convert_to(secret, 'UTF8'));
$$;

revoke all on function public.clinic_patient_estimate(text) from public;
grant execute on function public.clinic_patient_estimate(text) to anon, authenticated;
