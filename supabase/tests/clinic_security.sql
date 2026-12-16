-- Run against an isolated Supabase database after applying the clinic migration.
-- The transaction leaves no test records behind.
begin;

insert into auth.users (id, aud, role, email, created_at, updated_at)
values
  ('e73a8918-7d99-4c7f-9580-6c0014a00001', 'authenticated', 'authenticated', 'clinic-test-1@example.invalid', now(), now()),
  ('e73a8918-7d99-4c7f-9580-6c0014a00002', 'authenticated', 'authenticated', 'clinic-test-2@example.invalid', now(), now());
insert into public.clinic_receptionists (user_id)
values ('e73a8918-7d99-4c7f-9580-6c0014a00001');
insert into public.clinic_patients
  (code, name, phone, priority, queue_order, status_secret_hash, estimated_at, estimate_updated_at)
values
  ('T01', 'Private name', '1234567890', 'emergency', 1,
   pg_catalog.sha256(pg_catalog.convert_to(repeat('a', 64), 'UTF8')), now(), now());

set local role anon;
do $$
declare result json;
begin
  if has_table_privilege('public.clinic_patients', 'select')
     or has_table_privilege('public.clinic_doctor', 'select')
     or has_table_privilege('public.clinic_receptionists', 'select') then
    raise exception 'Anonymous role has direct access to clinic tables';
  end if;
  select row_to_json(s) into result from public.clinic_patient_estimate(repeat('a', 64)) s;
  if result is null or (result::jsonb - 'estimated_at' - 'estimate_updated_at') <> '{}'::jsonb then
    raise exception 'Public estimate is missing or exposes extra fields: %', result;
  end if;
  if exists (select 1 from public.clinic_patient_estimate(repeat('b', 64)))
     or exists (select 1 from public.clinic_patient_estimate('short')) then
    raise exception 'Wrong secret returned patient data';
  end if;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e73a8918-7d99-4c7f-9580-6c0014a00002', true);
select set_config('request.jwt.claims', '{"sub":"e73a8918-7d99-4c7f-9580-6c0014a00002","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.clinic_patients) or exists (select 1 from public.clinic_doctor) then
    raise exception 'Unapproved user can read clinic data';
  end if;
  begin
    insert into public.clinic_patients (code, name, phone, queue_order, status_secret_hash)
    values ('T02', 'Unauthorized', '1', 2, pg_catalog.sha256(pg_catalog.convert_to('unauthorized', 'UTF8')));
    raise exception 'Unapproved user can insert patients';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;
select set_config('request.jwt.claim.sub', 'e73a8918-7d99-4c7f-9580-6c0014a00001', true);
select set_config('request.jwt.claims', '{"sub":"e73a8918-7d99-4c7f-9580-6c0014a00001","role":"authenticated"}', true);
do $$
begin
  if not exists (select 1 from public.clinic_patients where code = 'T01')
     or not exists (select 1 from public.clinic_doctor) then
    raise exception 'Approved receptionist cannot read clinic data';
  end if;
end;
$$;

reset role;
update public.clinic_doctor
set break_started_at = now() - interval '20 minutes',
    break_expected_end_at = now() - interval '1 minute';
set local role anon;
do $$
begin
  if (select estimated_at from public.clinic_patient_estimate(repeat('a', 64))) is not null then
    raise exception 'An overdue break must suppress the public estimate';
  end if;
end;
$$;
rollback;
