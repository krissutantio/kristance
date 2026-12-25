-- Kristance V2 Phase B2 Migration: Per-Kid Fullness & Daily Treat Basket
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

alter table public.pet_state
  add column if not exists kid_fed_at jsonb not null default '{}'::jsonb,
  add column if not exists last_treat_basket_date text;

-- Re-assert explicit least-privilege grants (required on newer Supabase projects)
grant select, insert, update on public.pet_state to authenticated;
grant select, insert, update, delete on public.pet_state to service_role;
