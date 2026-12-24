-- Kristance Step 3 Migration: Waking Hours, Low-Key/Pause Modes & Push Subscriptions
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

-- ---------------------------------------------------------------------------
-- 1. Extend public.profiles with prompt preferences
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists wake_hour smallint not null default 8
    check (wake_hour >= 0 and wake_hour <= 23),
  add column if not exists sleep_hour smallint not null default 22
    check (sleep_hour >= 0 and sleep_hour <= 23),
  add column if not exists prompt_mode text not null default 'hourly'
    check (prompt_mode in ('hourly', 'low_key')),
  add column if not exists prompts_paused boolean not null default false,
  add column if not exists prompts_paused_until timestamptz,
  add column if not exists last_prompted_slot text;

-- ---------------------------------------------------------------------------
-- 2. Push Subscriptions Table (per-device Web Push endpoints)
-- ---------------------------------------------------------------------------

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------------------
-- 3. Least-Privilege Grants & Strict Row-Level Security (RLS)
-- ---------------------------------------------------------------------------

grant usage on schema public to service_role;
grant select, insert, update, delete on public.push_subscriptions to authenticated, service_role;
grant select, update on public.profiles to service_role;
grant select on public.couples to service_role;
grant select, delete on public.clips to service_role;
grant select, delete on public.clip_reactions to service_role;

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subs_select_own" on public.push_subscriptions;
create policy "push_subs_select_own"
  on public.push_subscriptions
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "push_subs_insert_own" on public.push_subscriptions;
create policy "push_subs_insert_own"
  on public.push_subscriptions
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "push_subs_update_own" on public.push_subscriptions;
create policy "push_subs_update_own"
  on public.push_subscriptions
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "push_subs_delete_own" on public.push_subscriptions;
create policy "push_subs_delete_own"
  on public.push_subscriptions
  for delete
  to authenticated
  using (user_id = auth.uid());
