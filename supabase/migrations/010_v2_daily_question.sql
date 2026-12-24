-- Kristance V2 Step 2 Migration: Daily Question (Blind Reveal & Encrypted Journal)
-- Run this once in the Supabase SQL Editor (safe to re-run; idempotent).

create table if not exists public.daily_question_answers (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  question_date date not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  answer_ciphertext text not null,
  answer_iv text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (couple_id, question_date, user_id)
);

create index if not exists daily_question_answers_couple_date_idx
  on public.daily_question_answers (couple_id, question_date desc);

-- Explicit least-privilege grants (required on newer Supabase projects)
grant select, insert, update, delete on public.daily_question_answers to authenticated;
grant select, insert, update, delete on public.daily_question_answers to service_role;

alter table public.daily_question_answers enable row level security;

drop policy if exists "daily_q_select_paired_couple" on public.daily_question_answers;
create policy "daily_q_select_paired_couple"
  on public.daily_question_answers
  for select
  to authenticated
  using (
    couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = daily_question_answers.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "daily_q_insert_paired_couple" on public.daily_question_answers;
create policy "daily_q_insert_paired_couple"
  on public.daily_question_answers
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and couple_id = public.my_couple_id()
    and exists (
      select 1 from public.couples c
      where c.id = daily_question_answers.couple_id and c.status = 'paired'
    )
  );

drop policy if exists "daily_q_update_own" on public.daily_question_answers;
create policy "daily_q_update_own"
  on public.daily_question_answers
  for update
  to authenticated
  using (
    user_id = auth.uid()
    and couple_id = public.my_couple_id()
  )
  with check (
    user_id = auth.uid()
    and couple_id = public.my_couple_id()
  );

drop policy if exists "daily_q_delete_own" on public.daily_question_answers;
create policy "daily_q_delete_own"
  on public.daily_question_answers
  for delete
  to authenticated
  using (
    user_id = auth.uid()
    and couple_id = public.my_couple_id()
  );

-- Realtime publication (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'daily_question_answers'
  ) then
    alter publication supabase_realtime add table public.daily_question_answers;
  end if;
end;
$$;
