-- Kristance V2 Step 1 Migration: Partner Pulse (Manual-City Weather, Encrypted Status) & Gentle Check-Ins
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

-- 1. Extend profiles with coarse city/weather preference (zero GPS) & encrypted status
alter table public.profiles
  add column if not exists weather_city text,
  add column if not exists weather_lat double precision,
  add column if not exists weather_lon double precision,
  add column if not exists temp_unit text not null default 'F',
  add column if not exists status_ciphertext text,
  add column if not exists status_iv text,
  add column if not exists status_updated_at timestamptz,
  add column if not exists last_checkin_push_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_temp_unit_check'
  ) then
    alter table public.profiles
      add constraint profiles_temp_unit_check check (temp_unit in ('F', 'C'));
  end if;
end;
$$;

-- 2. Encrypted gentle check-ins table
create table if not exists public.partner_checkins (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  payload_ciphertext text not null,
  payload_iv text not null,
  created_at timestamptz not null default now()
);

create index if not exists partner_checkins_couple_created_idx
  on public.partner_checkins (couple_id, created_at desc);

-- Explicit least-privilege grants (required on newer Supabase projects)
grant select, insert, update on public.profiles to authenticated;
grant select, update on public.profiles to service_role;

grant select, insert, delete on public.partner_checkins to authenticated;
grant select, insert, delete on public.partner_checkins to service_role;

-- 3. Row-Level Security on partner_checkins
alter table public.partner_checkins enable row level security;

drop policy if exists "checkins_select_paired_couple" on public.partner_checkins;
create policy "checkins_select_paired_couple"
  on public.partner_checkins
  for select
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = partner_checkins.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "checkins_insert_paired_couple" on public.partner_checkins;
create policy "checkins_insert_paired_couple"
  on public.partner_checkins
  for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = partner_checkins.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "checkins_delete_paired_couple" on public.partner_checkins;
create policy "checkins_delete_paired_couple"
  on public.partner_checkins
  for delete
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = partner_checkins.couple_id and c.status = 'paired'
    )
  );

-- 4. Realtime publication (idempotent; profiles is already published in 001)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'partner_checkins'
  ) then
    alter publication supabase_realtime add table public.partner_checkins;
  end if;
end;
$$;
