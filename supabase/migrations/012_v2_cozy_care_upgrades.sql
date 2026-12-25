-- Kristance V2 Phase B Migration: Cozy Care Hearts & Cuddle Upgrades
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

alter table public.pet_state
  add column if not exists hearts_count integer not null default 0,
  add column if not exists total_hearts_earned integer not null default 0,
  add column if not exists care_upgrades jsonb not null default '{}'::jsonb,
  add column if not exists last_hearts_collected_at timestamptz not null default now();

-- Re-assert explicit least-privilege grants (required on newer Supabase projects)
grant select, insert, update on public.pet_state to authenticated;
grant select, insert, update, delete on public.pet_state to service_role;
