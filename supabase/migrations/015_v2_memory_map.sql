-- Kristance V2 Step 5 (Idea #4) Migration: Private Encrypted Memory Map
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

create table if not exists public.memory_pins (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('visited', 'dream')) default 'visited',
  payload_ciphertext text not null,
  payload_iv text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists memory_pins_couple_created_idx
  on public.memory_pins (couple_id, created_at desc);

-- Explicit least-privilege grants (required on newer Supabase projects)
grant select, insert, update, delete on public.memory_pins to authenticated;
grant select, insert, update, delete on public.memory_pins to service_role;

alter table public.memory_pins enable row level security;

drop policy if exists "memory_pins_select_paired_couple" on public.memory_pins;
create policy "memory_pins_select_paired_couple"
  on public.memory_pins
  for select
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = memory_pins.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "memory_pins_insert_paired_couple" on public.memory_pins;
create policy "memory_pins_insert_paired_couple"
  on public.memory_pins
  for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = memory_pins.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "memory_pins_update_paired_couple" on public.memory_pins;
create policy "memory_pins_update_paired_couple"
  on public.memory_pins
  for update
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = memory_pins.couple_id and c.status = 'paired'
    )
  )
  with check (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = memory_pins.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "memory_pins_delete_paired_couple" on public.memory_pins;
create policy "memory_pins_delete_paired_couple"
  on public.memory_pins
  for delete
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = memory_pins.couple_id and c.status = 'paired'
    )
  );

-- Enable Realtime sync (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'memory_pins'
  ) then
    alter publication supabase_realtime add table public.memory_pins;
  end if;
end;
$$;
