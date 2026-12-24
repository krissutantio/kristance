-- Kristance Step 1 Migration: Sign-in, Long-Distance Pairing & E2EE Foundation
-- Run this once in the Supabase SQL Editor (free plan, no extensions required beyond pgcrypto/gen_random_uuid built into Postgres).

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.couples (
  id uuid primary key default gen_random_uuid(),
  partner_a_id uuid not null references auth.users(id) on delete cascade,
  partner_b_id uuid references auth.users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'paired')),
  invite_code_hash text,
  invite_expires_at timestamptz,
  key_fingerprint text not null,
  created_at timestamptz not null default now(),
  paired_at timestamptz
);

-- Enforce at most ONE active couple row on this private instance.
create unique index if not exists one_active_couple_only
  on public.couples ((true));

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  couple_id uuid references public.couples(id) on delete set null,
  timezone text not null default 'UTC',
  created_at timestamptz not null default now()
);

create table if not exists public.encrypted_pings (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  ciphertext text not null,
  iv text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Hard 2-User Cap Trigger on auth.users
-- ---------------------------------------------------------------------------

create or replace function public.enforce_two_user_limit()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_count integer;
  v_is_paired boolean;
begin
  select count(*) into v_user_count from auth.users;
  select exists(select 1 from public.couples where status = 'paired') into v_is_paired;

  if v_user_count >= 2 or v_is_paired then
    raise exception 'Sign-ups are closed for this private Kristance instance.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_two_user_limit on auth.users;
create trigger trg_enforce_two_user_limit
  before insert on auth.users
  for each row
  execute function public.enforce_two_user_limit();

-- ---------------------------------------------------------------------------
-- 3. Helper & Audited RPC Functions
-- ---------------------------------------------------------------------------

create or replace function public.my_couple_id()
returns uuid
language sql
stable
security definer
set search_path = public, auth
as $$
  select couple_id from public.profiles where id = auth.uid();
$$;

create or replace function public.get_signup_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_user_count integer;
  v_is_paired boolean;
begin
  select count(*) into v_user_count from auth.users;
  select exists(select 1 from public.couples where status = 'paired') into v_is_paired;

  return jsonb_build_object(
    'signups_open', (v_user_count < 2 and not v_is_paired),
    'user_count', v_user_count,
    'is_paired', v_is_paired
  );
end;
$$;

revoke all on function public.get_signup_status() from public;
grant execute on function public.get_signup_status() to anon, authenticated;

create or replace function public.create_couple_invite(
  p_invite_code_hash text,
  p_key_fingerprint text
)
returns public.couples
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_existing_couple_id uuid;
  v_couple public.couples;
begin
  if v_uid is null then
    raise exception 'You must be signed in to create a pairing invite.';
  end if;

  if length(trim(coalesce(p_invite_code_hash, ''))) < 32 then
    raise exception 'Invalid invite code hash.';
  end if;

  if length(trim(coalesce(p_key_fingerprint, ''))) < 8 then
    raise exception 'Invalid key fingerprint.';
  end if;

  select couple_id into v_existing_couple_id from public.profiles where id = v_uid;
  if v_existing_couple_id is not null then
    raise exception 'Your account is already linked to a couple.';
  end if;

  if exists(select 1 from public.couples) then
    raise exception 'A pairing invite already exists on this instance. Ask your partner for the invite or unpair first.';
  end if;

  insert into public.couples (
    partner_a_id,
    status,
    invite_code_hash,
    invite_expires_at,
    key_fingerprint
  )
  values (
    v_uid,
    'pending',
    lower(trim(p_invite_code_hash)),
    now() + interval '24 hours',
    upper(trim(p_key_fingerprint))
  )
  returning * into v_couple;

  update public.profiles
  set couple_id = v_couple.id
  where id = v_uid;

  return v_couple;
end;
$$;

revoke all on function public.create_couple_invite(text, text) from public;
grant execute on function public.create_couple_invite(text, text) to authenticated;

create or replace function public.regenerate_couple_invite(
  p_invite_code_hash text,
  p_key_fingerprint text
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
    raise exception 'You must be signed in.';
  end if;

  if length(trim(coalesce(p_invite_code_hash, ''))) < 32 then
    raise exception 'Invalid invite code hash.';
  end if;

  if length(trim(coalesce(p_key_fingerprint, ''))) < 8 then
    raise exception 'Invalid key fingerprint.';
  end if;

  update public.couples
  set
    invite_code_hash = lower(trim(p_invite_code_hash)),
    key_fingerprint = upper(trim(p_key_fingerprint)),
    invite_expires_at = now() + interval '24 hours'
  where partner_a_id = v_uid
    and status = 'pending'
  returning * into v_couple;

  if v_couple.id is null then
    raise exception 'No pending invite found for your account.';
  end if;

  return v_couple;
end;
$$;

revoke all on function public.regenerate_couple_invite(text, text) from public;
grant execute on function public.regenerate_couple_invite(text, text) to authenticated;

create or replace function public.accept_couple_invite(
  p_invite_code_hash text
)
returns public.couples
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_existing_couple_id uuid;
  v_couple public.couples;
begin
  if v_uid is null then
    raise exception 'You must be signed in to accept an invite.';
  end if;

  select couple_id into v_existing_couple_id from public.profiles where id = v_uid;
  if v_existing_couple_id is not null then
    raise exception 'Your account is already linked to a couple.';
  end if;

  update public.couples
  set
    partner_b_id = v_uid,
    status = 'paired',
    paired_at = now(),
    invite_code_hash = null,
    invite_expires_at = null
  where status = 'pending'
    and invite_code_hash = lower(trim(p_invite_code_hash))
    and invite_expires_at > now()
    and partner_a_id <> v_uid
  returning * into v_couple;

  if v_couple.id is null then
    raise exception 'That pairing invite is invalid, expired, or was created by this same account.';
  end if;

  update public.profiles
  set couple_id = v_couple.id
  where id = v_uid;

  return v_couple;
end;
$$;

revoke all on function public.accept_couple_invite(text) from public;
grant execute on function public.accept_couple_invite(text) to authenticated;

create or replace function public.unpair_couple()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_couple_id uuid;
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;

  select id into v_couple_id
  from public.couples
  where partner_a_id = v_uid or partner_b_id = v_uid
  limit 1;

  if v_couple_id is null then
    raise exception 'No paired couple or pending invite found.';
  end if;

  update public.profiles
  set couple_id = null
  where couple_id = v_couple_id;

  delete from public.couples
  where id = v_couple_id;
end;
$$;

revoke all on function public.unpair_couple() from public;
grant execute on function public.unpair_couple() to authenticated;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_couple_id uuid;
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;

  select id into v_couple_id
  from public.couples
  where partner_a_id = v_uid or partner_b_id = v_uid
  limit 1;

  if v_couple_id is not null then
    update public.profiles
    set couple_id = null
    where couple_id = v_couple_id;

    delete from public.couples
    where id = v_couple_id;
  end if;

  delete from public.profiles where id = v_uid;
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Least-Privilege Grants & Row-Level Security (RLS)
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;
grant execute on function public.my_couple_id() to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.couples to authenticated;
grant select, insert, delete on public.encrypted_pings to authenticated;

alter table public.couples enable row level security;
alter table public.profiles enable row level security;
alter table public.encrypted_pings enable row level security;

-- profiles
drop policy if exists "profiles_select_self_or_partner" on public.profiles;
create policy "profiles_select_self_or_partner"
  on public.profiles
  for select
  using (
    id = auth.uid()
    or (couple_id is not null and couple_id = public.my_couple_id())
  );

drop policy if exists "profiles_insert_self" on public.profiles;
create policy "profiles_insert_self"
  on public.profiles
  for insert
  with check (id = auth.uid());

drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self"
  on public.profiles
  for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- couples (writes happen strictly via SECURITY DEFINER RPCs above)
drop policy if exists "couples_select_members" on public.couples;
create policy "couples_select_members"
  on public.couples
  for select
  using (partner_a_id = auth.uid() or partner_b_id = auth.uid());

-- encrypted_pings (only accessible when couple is paired)
drop policy if exists "pings_select_paired_couple" on public.encrypted_pings;
create policy "pings_select_paired_couple"
  on public.encrypted_pings
  for select
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = encrypted_pings.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "pings_insert_paired_couple" on public.encrypted_pings;
create policy "pings_insert_paired_couple"
  on public.encrypted_pings
  for insert
  with check (
    sender_id = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = encrypted_pings.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "pings_delete_paired_couple" on public.encrypted_pings;
create policy "pings_delete_paired_couple"
  on public.encrypted_pings
  for delete
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = encrypted_pings.couple_id and c.status = 'paired'
    )
  );

-- ---------------------------------------------------------------------------
-- 5. Realtime Publication (idempotent)
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'couples'
  ) then
    alter publication supabase_realtime add table public.couples;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'encrypted_pings'
  ) then
    alter publication supabase_realtime add table public.encrypted_pings;
  end if;
end;
$$;
