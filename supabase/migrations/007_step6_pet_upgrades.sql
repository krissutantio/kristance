-- Kristance Step 6 Polish Migration: Per-Kid Outfits & Tamper-Proof Reward Claims
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

-- 1. Individual outfit per stuffed animal kid
alter table public.pet_state
  add column if not exists plushie_outfits jsonb not null default '{}'::jsonb;

-- 2. Anti-cheat reward claim ledger (prevents delete & repost snack/outfit farming)
create table if not exists public.pet_reward_claims (
  couple_id uuid not null references public.couples(id) on delete cascade,
  claim_key text not null,
  claimed_at timestamptz not null default now(),
  primary key (couple_id, claim_key)
);

-- Deliberately NO delete grant for authenticated so claim history cannot be wiped!
grant select, insert on public.pet_reward_claims to authenticated;
grant select, insert, delete on public.pet_reward_claims to service_role;

alter table public.pet_reward_claims enable row level security;

drop policy if exists "pet_reward_claims_select_paired" on public.pet_reward_claims;
create policy "pet_reward_claims_select_paired"
  on public.pet_reward_claims for select to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = pet_reward_claims.couple_id and c.status = 'paired')
  );

drop policy if exists "pet_reward_claims_insert_paired" on public.pet_reward_claims;
create policy "pet_reward_claims_insert_paired"
  on public.pet_reward_claims for insert to authenticated
  with check (
    couple_id = public.my_couple_id()
    and exists (select 1 from public.couples c where c.id = pet_reward_claims.couple_id and c.status = 'paired')
  );
