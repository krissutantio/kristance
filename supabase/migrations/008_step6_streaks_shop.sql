-- Kristance Step 6b Migration: Both-Partner Daily Streak & 5-Task Tracker
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

alter table public.pet_state
  add column if not exists daily_tasks jsonb not null default '{}'::jsonb,
  add column if not exists streak_days int not null default 0,
  add column if not exists best_streak_days int not null default 0,
  add column if not exists last_streak_date date;

-- Re-assert explicit least-privilege grants (required on newer Supabase projects)
grant select, insert, update on public.pet_state to authenticated;
grant select, insert, update, delete on public.pet_state to service_role;
