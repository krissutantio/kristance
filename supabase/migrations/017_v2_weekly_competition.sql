-- Kristance V2 Step 7 Migration: Per-Partner Interaction Counter & Weekly Competition
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

create table if not exists public.partner_weekly_stats (
  couple_id uuid not null references public.couples(id) on delete cascade,
  week_key text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  cuddles integer not null default 0 check (cuddles >= 0),
  feeds integer not null default 0 check (feeds >= 0),
  clips integer not null default 0 check (clips >= 0),
  ootds integer not null default 0 check (ootds >= 0),
  questions integer not null default 0 check (questions >= 0),
  doodles integer not null default 0 check (doodles >= 0),
  checkins integer not null default 0 check (checkins >= 0),
  updated_at timestamptz not null default now(),
  primary key (couple_id, week_key, user_id)
);

create index if not exists partner_weekly_stats_couple_week_idx
  on public.partner_weekly_stats (couple_id, week_key desc);

-- Explicit least-privilege grants (required on newer Supabase projects)
grant select, insert, update on public.partner_weekly_stats to authenticated;
grant select, insert, update, delete on public.partner_weekly_stats to service_role;

alter table public.partner_weekly_stats enable row level security;

drop policy if exists "weekly_stats_select_paired_couple" on public.partner_weekly_stats;
create policy "weekly_stats_select_paired_couple"
  on public.partner_weekly_stats
  for select
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = partner_weekly_stats.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "weekly_stats_insert_self" on public.partner_weekly_stats;
create policy "weekly_stats_insert_self"
  on public.partner_weekly_stats
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = partner_weekly_stats.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "weekly_stats_update_self" on public.partner_weekly_stats;
create policy "weekly_stats_update_self"
  on public.partner_weekly_stats
  for update
  to authenticated
  using (
    user_id = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = partner_weekly_stats.couple_id and c.status = 'paired'
    )
  )
  with check (
    user_id = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = partner_weekly_stats.couple_id and c.status = 'paired'
    )
  );

-- Atomic per-partner increment RPC (security invoker enforces RLS)
create or replace function public.increment_weekly_stat(
  p_week_key text,
  p_cuddles int default 0,
  p_feeds int default 0,
  p_clips int default 0,
  p_ootds int default 0,
  p_questions int default 0,
  p_doodles int default 0,
  p_checkins int default 0
)
returns public.partner_weekly_stats
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_couple_id uuid := public.my_couple_id();
  v_user_id uuid := auth.uid();
  v_row public.partner_weekly_stats;
begin
  if v_couple_id is null or v_user_id is null then
    raise exception 'Not paired or not authenticated';
  end if;

  insert into public.partner_weekly_stats (
    couple_id, week_key, user_id,
    cuddles, feeds, clips, ootds, questions, doodles, checkins, updated_at
  )
  values (
    v_couple_id,
    p_week_key,
    v_user_id,
    greatest(0, least(coalesce(p_cuddles, 0), 500)),
    greatest(0, least(coalesce(p_feeds, 0), 500)),
    greatest(0, least(coalesce(p_clips, 0), 500)),
    greatest(0, least(coalesce(p_ootds, 0), 500)),
    greatest(0, least(coalesce(p_questions, 0), 500)),
    greatest(0, least(coalesce(p_doodles, 0), 500)),
    greatest(0, least(coalesce(p_checkins, 0), 500)),
    now()
  )
  on conflict (couple_id, week_key, user_id) do update
  set cuddles = partner_weekly_stats.cuddles + excluded.cuddles,
      feeds = partner_weekly_stats.feeds + excluded.feeds,
      clips = partner_weekly_stats.clips + excluded.clips,
      ootds = partner_weekly_stats.ootds + excluded.ootds,
      questions = partner_weekly_stats.questions + excluded.questions,
      doodles = partner_weekly_stats.doodles + excluded.doodles,
      checkins = partner_weekly_stats.checkins + excluded.checkins,
      updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

grant execute on function public.increment_weekly_stat(text, int, int, int, int, int, int, int) to authenticated;
grant execute on function public.increment_weekly_stat(text, int, int, int, int, int, int, int) to service_role;

-- Enable Realtime sync (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'partner_weekly_stats'
  ) then
    alter publication supabase_realtime add table public.partner_weekly_stats;
  end if;
end;
$$;
