-- Kristance Step 2 Migration: Encrypted Clips, Voice/Emoji Reactions & Private Media Storage
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

-- ---------------------------------------------------------------------------
-- 1. Private Encrypted Media Storage Bucket (couple-media)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'couple-media',
  'couple-media',
  false,
  5242880,
  array['application/octet-stream']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "couple_media_select" on storage.objects;
create policy "couple_media_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'couple-media'
    and (storage.foldername(name))[1] = public.my_couple_id()::text
    and exists (
      select 1 from public.couples c
      where c.id = public.my_couple_id() and c.status = 'paired'
    )
  );

drop policy if exists "couple_media_insert" on storage.objects;
create policy "couple_media_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'couple-media'
    and (storage.foldername(name))[1] = public.my_couple_id()::text
    and exists (
      select 1 from public.couples c
      where c.id = public.my_couple_id() and c.status = 'paired'
    )
  );

drop policy if exists "couple_media_delete" on storage.objects;
create policy "couple_media_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'couple-media'
    and (storage.foldername(name))[1] = public.my_couple_id()::text
    and exists (
      select 1 from public.couples c
      where c.id = public.my_couple_id() and c.status = 'paired'
    )
  );

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.clips (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date text not null,
  hour_slot smallint not null check (hour_slot >= 0 and hour_slot <= 23),
  storage_path text not null,
  media_iv text not null,
  mime_type text not null,
  duration_ms integer not null,
  size_bytes integer not null,
  caption_ciphertext text,
  caption_iv text,
  recorded_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  unique (couple_id, user_id, local_date, hour_slot)
);

create index if not exists clips_couple_date_idx
  on public.clips (couple_id, local_date, recorded_at desc);

create table if not exists public.clip_reactions (
  id uuid primary key default gen_random_uuid(),
  clip_id uuid not null references public.clips(id) on delete cascade,
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('emoji', 'voice')),
  emoji_ciphertext text,
  emoji_iv text,
  voice_storage_path text,
  voice_iv text,
  voice_mime_type text,
  voice_duration_ms integer,
  voice_size_bytes integer,
  created_at timestamptz not null default now()
);

create index if not exists clip_reactions_clip_idx
  on public.clip_reactions (clip_id, created_at asc);

create index if not exists clip_reactions_couple_idx
  on public.clip_reactions (couple_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 3. Least-Privilege Grants & Row-Level Security (RLS)
-- ---------------------------------------------------------------------------

grant select, insert, delete on public.clips to authenticated;
grant select, insert, delete on public.clip_reactions to authenticated;

alter table public.clips enable row level security;
alter table public.clip_reactions enable row level security;

-- clips
drop policy if exists "clips_select_paired_couple" on public.clips;
create policy "clips_select_paired_couple"
  on public.clips
  for select
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = clips.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "clips_insert_paired_couple" on public.clips;
create policy "clips_insert_paired_couple"
  on public.clips
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = clips.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "clips_delete_paired_couple" on public.clips;
create policy "clips_delete_paired_couple"
  on public.clips
  for delete
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = clips.couple_id and c.status = 'paired'
    )
  );

-- clip_reactions
drop policy if exists "clip_reactions_select_paired_couple" on public.clip_reactions;
create policy "clip_reactions_select_paired_couple"
  on public.clip_reactions
  for select
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = clip_reactions.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "clip_reactions_insert_paired_couple" on public.clip_reactions;
create policy "clip_reactions_insert_paired_couple"
  on public.clip_reactions
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = clip_reactions.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "clip_reactions_delete_paired_couple" on public.clip_reactions;
create policy "clip_reactions_delete_paired_couple"
  on public.clip_reactions
  for delete
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = clip_reactions.couple_id and c.status = 'paired'
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Realtime Publication (idempotent)
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'clips'
  ) then
    alter publication supabase_realtime add table public.clips;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'clip_reactions'
  ) then
    alter publication supabase_realtime add table public.clip_reactions;
  end if;
end;
$$;
