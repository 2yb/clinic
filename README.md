# Clinic Queue

An independent clinic queue foundation. This repository contains queue-order
and waiting-time calculations, status-link secrets, a Supabase schema, and
focused tests.

## Current scope

This is the phase 1 foundation, not a deployed clinic application. Reception
screens, booking endpoints, authentication flows, live updates, and alert
delivery are not implemented. Do not use it to manage real patient records yet.

The Supabase migration is intended for an isolated clinic project. Receptionist
access requires both a Supabase Auth account and an approved UUID in
`public.clinic_receptionists`; signing in alone does not grant access. Anonymous
users cannot read the clinic tables. The status-estimate function accepts a
256-bit bearer secret and returns only the estimate and its update time; the
database stores only the SHA-256 hash. Keep future status links out of logs,
analytics, and referrer headers.

Queue order preserves existing manual order. New emergencies go first; new
priority patients go after the last existing emergency or priority patient.
Skipped patients rejoin by priority, changing a checked-in patient's priority
reinserts them, and unchecked bookings count in estimates but are skipped when
calling the next patient. Queue mutations and code allocation must be
transactional when reception and booking flows are implemented.

Estimates use the latest five completed consultations on the current Kolkata
calendar day, or ten minutes if none have completed. Consultation durations
exclude breaks. An overdue break suppresses public estimates until reception
updates or resumes it. Estimates are rounded to the nearest 15 minutes; the
reach-by time is 15 minutes earlier.

## Test

Requires Node.js 22.6 or newer.

```powershell
npm test
```

## Supabase setup and database test

Apply `supabase/migrations/20261216130000_clinic_queue.sql` only to an isolated
Supabase project. Create one Auth user per receptionist and add each approved
user UUID to `public.clinic_receptionists` using a trusted database
administrator.

After applying the migration, the security test can be run with
`psql -v ON_ERROR_STOP=1` against that isolated database. It creates test
records inside a transaction and rolls them back.
