-- Kristance V2 Step 3 Migration: Immersive Plushie Room (Themes, Decor & Petting Counter)
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

alter table public.pet_state
  add column if not exists room_theme text not null default 'linen_loft',
  add column if not exists unlocked_themes text[] not null default array['linen_loft'],
  add column if not exists room_decor text[] not null default array['fairy_lights', 'cozy_rug'],
  add column if not exists unlocked_decor text[] not null default array['fairy_lights', 'cozy_rug'],
  add column if not exists total_pets int not null default 0;

-- Re-assert explicit least-privilege grants (required on newer Supabase projects)
grant select, insert, update on public.pet_state to authenticated;
grant select, insert, update, delete on public.pet_state to service_role;
