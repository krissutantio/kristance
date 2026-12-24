-- Kristance Step 5 Migration: Shared Virtual Pet Crew (All 10 Stuffed Animal Kids)
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

create table if not exists public.pet_state (
  couple_id uuid primary key references public.couples(id) on delete cascade,
  featured_plushie text not null default 'rogers'
    check (featured_plushie in ('rogers','ellie','chubs','snowy','miffy','ella','charles','pammy','lanabelle','bows')),
  equipped_outfit text not null default 'none',
  unlocked_outfits text[] not null default array['none']::text[],
  food_count integer not null default 3 check (food_count >= 0),
  total_fed integer not null default 0,
  clip_reward_count integer not null default 0,
  last_fed_at timestamptz,
  last_activity_at timestamptz not null default now(),
  last_bonus_date text,
  updated_at timestamptz not null default now()
);

-- Explicit least-privilege grants (authenticated + service_role)
grant select, insert, update on public.pet_state to authenticated, service_role;

alter table public.pet_state enable row level security;

drop policy if exists "pet_state_select_paired" on public.pet_state;
create policy "pet_state_select_paired"
  on public.pet_state for select to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = pet_state.couple_id and c.status = 'paired')
  );

drop policy if exists "pet_state_insert_paired" on public.pet_state;
create policy "pet_state_insert_paired"
  on public.pet_state for insert to authenticated
  with check (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = pet_state.couple_id and c.status = 'paired')
  );

drop policy if exists "pet_state_update_paired" on public.pet_state;
create policy "pet_state_update_paired"
  on public.pet_state for update to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = pet_state.couple_id and c.status = 'paired')
  )
  with check (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = pet_state.couple_id and c.status = 'paired')
  );

-- Realtime publication (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pet_state'
  ) then
    alter publication supabase_realtime add table public.pet_state;
  end if;
end;
$$;
