-- Phase 88: the new Weekly page.
-- Adds how a task went (partly / not done, with the reason in notes), which days
-- it is planned for and was done on, and reasons kept to yourself.
-- Nothing saved is changed or removed. Safe to run more than once.
-- Run this after phase 87.

alter table public.weekly_tasks add column if not exists outcome text;
alter table public.weekly_tasks drop constraint if exists weekly_tasks_outcome_check;
alter table public.weekly_tasks add constraint weekly_tasks_outcome_check check (outcome in ('partly', 'not_done'));
comment on column public.weekly_tasks.outcome is 'How it went when it was not finished. Empty while open; a finished task uses complete.';

-- Days are 0 = Monday to 6 = Sunday. day_of_week still holds a single planned day.
alter table public.weekly_tasks add column if not exists plan_days smallint[];
alter table public.weekly_tasks add column if not exists done_days smallint[] not null default '{}';
-- The task in an earlier week that this one was brought in from.
alter table public.weekly_tasks add column if not exists carried_from uuid references public.weekly_tasks(id) on delete set null;
create index if not exists weekly_tasks_carried_from on public.weekly_tasks (carried_from) where carried_from is not null;

-- A finished task can't also be partly done, wherever it was ticked.
create or replace function public.clear_weekly_outcome() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.complete then new.outcome := null; end if;
  return new;
end $$;
drop trigger if exists weekly_tasks_clear_outcome on public.weekly_tasks;
create trigger weekly_tasks_clear_outcome before insert or update on public.weekly_tasks for each row execute function public.clear_weekly_outcome();

-- Partners can read each other's weekly tasks, so a reason someone keeps to
-- themselves lives here, where only they can read it.
create table if not exists public.weekly_private_notes (
  task_id uuid primary key references public.weekly_tasks(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  note text not null
);
alter table public.weekly_private_notes enable row level security;
drop policy if exists "weekly_private_notes: owner" on public.weekly_private_notes;
create policy "weekly_private_notes: owner" on public.weekly_private_notes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and exists (select 1 from public.weekly_tasks t where t.id = task_id and t.user_id = auth.uid()));
revoke all on public.weekly_private_notes from anon;
grant select, insert, update, delete on public.weekly_private_notes to authenticated;
