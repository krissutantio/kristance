-- Kristance V2 Step 4 (Idea #2) Migration: Encrypted Doodle Board & Sticky Notes
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

create table if not exists public.doodles (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  payload_ciphertext text not null,
  payload_iv text not null,
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create index if not exists doodles_couple_created_idx
  on public.doodles (couple_id, created_at desc);

-- Explicit least-privilege grants (required on newer Supabase projects)
grant select, insert, update, delete on public.doodles to authenticated;
grant select, insert, update, delete on public.doodles to service_role;

alter table public.doodles enable row level security;

drop policy if exists "doodles_select_paired_couple" on public.doodles;
create policy "doodles_select_paired_couple"
  on public.doodles
  for select
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = doodles.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "doodles_insert_paired_couple" on public.doodles;
create policy "doodles_insert_paired_couple"
  on public.doodles
  for insert
  to authenticated
  with check (
    author_id = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = doodles.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "doodles_update_paired_couple" on public.doodles;
create policy "doodles_update_paired_couple"
  on public.doodles
  for update
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = doodles.couple_id and c.status = 'paired'
    )
  )
  with check (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = doodles.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "doodles_delete_paired_couple" on public.doodles;
create policy "doodles_delete_paired_couple"
  on public.doodles
  for delete
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = doodles.couple_id and c.status = 'paired'
    )
  );

-- Enable Realtime sync (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'doodles'
  ) then
    alter publication supabase_realtime add table public.doodles;
  end if;
end;
$$;
