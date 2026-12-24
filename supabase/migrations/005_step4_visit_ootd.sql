-- Kristance Step 4 Migration: Visit Countdown, Shared Checklist & Outfit of the Day (Option B)
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

-- ---------------------------------------------------------------------------
-- 1. Extend public.couples for Next Visit Countdown
-- ---------------------------------------------------------------------------

alter table public.couples
  add column if not exists next_visit_at timestamptz,
  add column if not exists visit_title_ciphertext text,
  add column if not exists visit_title_iv text;

create or replace function public.set_next_visit(
  p_next_visit_at timestamptz,
  p_title_ciphertext text default null,
  p_title_iv text default null
)
returns public.couples
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_couple public.couples;
begin
  if v_uid is null then
    raise exception 'You must be signed in to update the visit date.';
  end if;

  update public.couples
  set
    next_visit_at = p_next_visit_at,
    visit_title_ciphertext = case when p_next_visit_at is null then null else p_title_ciphertext end,
    visit_title_iv = case when p_next_visit_at is null then null else p_title_iv end
  where status = 'paired'
    and (partner_a_id = v_uid or partner_b_id = v_uid)
  returning * into v_couple;

  if v_couple.id is null then
    raise exception 'No paired couple found for your account.';
  end if;

  return v_couple;
end;
$$;

revoke all on function public.set_next_visit(timestamptz, text, text) from public;
grant execute on function public.set_next_visit(timestamptz, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Tables: visit_todos, ootd_posts, ootd_reactions
-- ---------------------------------------------------------------------------

create table if not exists public.visit_todos (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  text_ciphertext text not null,
  text_iv text not null,
  is_done boolean not null default false,
  completed_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists visit_todos_couple_idx
  on public.visit_todos (couple_id, is_done, created_at desc);

create table if not exists public.ootd_posts (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date text not null,
  storage_path text not null,
  media_iv text not null,
  mime_type text not null default 'image/jpeg',
  size_bytes integer not null,
  caption_ciphertext text,
  caption_iv text,
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  unique (couple_id, user_id, local_date)
);

create index if not exists ootd_posts_couple_date_idx
  on public.ootd_posts (couple_id, local_date desc);

create index if not exists ootd_posts_couple_fav_idx
  on public.ootd_posts (couple_id, is_favorite, local_date desc);

create table if not exists public.ootd_reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.ootd_posts(id) on delete cascade,
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('emoji', 'note')),
  content_ciphertext text not null,
  content_iv text not null,
  created_at timestamptz not null default now()
);

create index if not exists ootd_reactions_post_idx
  on public.ootd_reactions (post_id, created_at asc);

-- ---------------------------------------------------------------------------
-- 3. Least-Privilege Grants (authenticated + service_role) & RLS
-- ---------------------------------------------------------------------------

grant select, insert, update, delete on public.visit_todos to authenticated, service_role;
grant select, insert, update, delete on public.ootd_posts to authenticated, service_role;
grant select, insert, delete on public.ootd_reactions to authenticated, service_role;

alter table public.visit_todos enable row level security;
alter table public.ootd_posts enable row level security;
alter table public.ootd_reactions enable row level security;

-- visit_todos
drop policy if exists "visit_todos_select_paired" on public.visit_todos;
create policy "visit_todos_select_paired"
  on public.visit_todos for select to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = visit_todos.couple_id and c.status = 'paired')
  );

drop policy if exists "visit_todos_insert_paired" on public.visit_todos;
create policy "visit_todos_insert_paired"
  on public.visit_todos for insert to authenticated
  with check (
    created_by = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = visit_todos.couple_id and c.status = 'paired')
  );

drop policy if exists "visit_todos_update_paired" on public.visit_todos;
create policy "visit_todos_update_paired"
  on public.visit_todos for update to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = visit_todos.couple_id and c.status = 'paired')
  )
  with check (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = visit_todos.couple_id and c.status = 'paired')
  );

drop policy if exists "visit_todos_delete_paired" on public.visit_todos;
create policy "visit_todos_delete_paired"
  on public.visit_todos for delete to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = visit_todos.couple_id and c.status = 'paired')
  );

-- ootd_posts
drop policy if exists "ootd_posts_select_paired" on public.ootd_posts;
create policy "ootd_posts_select_paired"
  on public.ootd_posts for select to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = ootd_posts.couple_id and c.status = 'paired')
  );

drop policy if exists "ootd_posts_insert_paired" on public.ootd_posts;
create policy "ootd_posts_insert_paired"
  on public.ootd_posts for insert to authenticated
  with check (
    user_id = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = ootd_posts.couple_id and c.status = 'paired')
  );

drop policy if exists "ootd_posts_update_paired" on public.ootd_posts;
create policy "ootd_posts_update_paired"
  on public.ootd_posts for update to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = ootd_posts.couple_id and c.status = 'paired')
  )
  with check (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = ootd_posts.couple_id and c.status = 'paired')
  );

drop policy if exists "ootd_posts_delete_paired" on public.ootd_posts;
create policy "ootd_posts_delete_paired"
  on public.ootd_posts for delete to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = ootd_posts.couple_id and c.status = 'paired')
  );

-- ootd_reactions
drop policy if exists "ootd_reactions_select_paired" on public.ootd_reactions;
create policy "ootd_reactions_select_paired"
  on public.ootd_reactions for select to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = ootd_reactions.couple_id and c.status = 'paired')
  );

drop policy if exists "ootd_reactions_insert_paired" on public.ootd_reactions;
create policy "ootd_reactions_insert_paired"
  on public.ootd_reactions for insert to authenticated
  with check (
    user_id = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = ootd_reactions.couple_id and c.status = 'paired')
  );

drop policy if exists "ootd_reactions_delete_paired" on public.ootd_reactions;
create policy "ootd_reactions_delete_paired"
  on public.ootd_reactions for delete to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = ootd_reactions.couple_id and c.status = 'paired')
  );

-- ---------------------------------------------------------------------------
-- 4. Realtime Publication (idempotent)
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'visit_todos'
  ) then
    alter publication supabase_realtime add table public.visit_todos;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ootd_posts'
  ) then
    alter publication supabase_realtime add table public.ootd_posts;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ootd_reactions'
  ) then
    alter publication supabase_realtime add table public.ootd_reactions;
  end if;
end;
$$;
