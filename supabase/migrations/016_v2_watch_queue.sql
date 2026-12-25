-- Kristance V2 Step 6 (Idea #3) Migration: Shared Encrypted Watch / Listen Queue
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

create table if not exists public.watch_queue_items (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  media_type text not null check (media_type in ('movie', 'show', 'music', 'podcast', 'video')) default 'movie',
  status text not null check (status in ('queued', 'in_progress', 'done')) default 'queued',
  payload_ciphertext text not null,
  payload_iv text not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists watch_queue_couple_created_idx
  on public.watch_queue_items (couple_id, created_at desc);

-- Explicit least-privilege grants (required on newer Supabase projects)
grant select, insert, update, delete on public.watch_queue_items to authenticated;
grant select, insert, update, delete on public.watch_queue_items to service_role;

alter table public.watch_queue_items enable row level security;

drop policy if exists "watch_queue_select_paired_couple" on public.watch_queue_items;
create policy "watch_queue_select_paired_couple"
  on public.watch_queue_items
  for select
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = watch_queue_items.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "watch_queue_insert_paired_couple" on public.watch_queue_items;
create policy "watch_queue_insert_paired_couple"
  on public.watch_queue_items
  for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = watch_queue_items.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "watch_queue_update_paired_couple" on public.watch_queue_items;
create policy "watch_queue_update_paired_couple"
  on public.watch_queue_items
  for update
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = watch_queue_items.couple_id and c.status = 'paired'
    )
  )
  with check (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = watch_queue_items.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "watch_queue_delete_paired_couple" on public.watch_queue_items;
create policy "watch_queue_delete_paired_couple"
  on public.watch_queue_items
  for delete
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = watch_queue_items.couple_id and c.status = 'paired'
    )
  );

-- Enable Realtime sync (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'watch_queue_items'
  ) then
    alter publication supabase_realtime add table public.watch_queue_items;
  end if;
end;
$$;
