-- Phase 87: the Partners page.

-- A message remembers what it's about, so it can be shown beside it later.
alter table public.comments add column if not exists about text;
alter table public.comments add column if not exists link text;

-- When a milestone was met.
alter table public.milestones add column if not exists completed_on date;
create or replace function public.stamp_milestone_met() returns trigger language plpgsql set search_path = public as $$
begin
  if new.complete and (tg_op = 'INSERT' or not coalesce(old.complete, false)) then
    new.completed_on := coalesce(new.completed_on, (now() at time zone 'Europe/London')::date);
  elsif not coalesce(new.complete, false) then
    new.completed_on := null;
  end if;
  return new;
end $$;
drop trigger if exists milestones_stamp_met on public.milestones;
create trigger milestones_stamp_met before insert or update of complete on public.milestones for each row execute function public.stamp_milestone_met();

-- The steps of a private goal are private too.
drop policy if exists "milestones: partner read" on public.milestones;
create policy "milestones: partner read" on public.milestones for select using (
  is_accepted_partner(user_id) and exists (select 1 from public.goals g where g.id = goal_id and not g.is_private));
drop policy if exists "milestone_tasks: partner read" on public.milestone_tasks;
create policy "milestone_tasks: partner read" on public.milestone_tasks for select using (
  is_accepted_partner(user_id) and exists (select 1 from public.milestones m join public.goals g on g.id = m.goal_id where m.id = milestone_id and not g.is_private));

-- Tasks for each other: a priority, when it was finished, and a link to the
-- to-do or weekly task it became, so ticking either one ticks both.
alter table public.partner_assignments add column if not exists priority_level text check (priority_level in ('urgent', 'high', 'medium', 'low'));
alter table public.partner_assignments add column if not exists done_at timestamptz;
alter table public.daily_todos add column if not exists partner_assignment_id uuid references public.partner_assignments(id) on delete set null;
alter table public.weekly_tasks add column if not exists partner_assignment_id uuid references public.partner_assignments(id) on delete set null;
-- When the person asked said they'd do it: a day, or the Monday of a week.
alter table public.partner_assignments add column if not exists planned_for date;
alter table public.partner_assignments add column if not exists planned_in text check (planned_in in ('day', 'week'));
create index if not exists weekly_tasks_partner_assignment on public.weekly_tasks (partner_assignment_id) where partner_assignment_id is not null;
create index if not exists daily_todos_partner_assignment on public.daily_todos (partner_assignment_id) where partner_assignment_id is not null;

create or replace function public.stamp_assignment_done() returns trigger language plpgsql set search_path = public as $$
begin
  if new.complete_to and (not new.is_joint or new.complete_from) then new.done_at := coalesce(old.done_at, now());
  else new.done_at := null; end if;
  return new;
end $$;
drop trigger if exists partner_assignments_stamp_done on public.partner_assignments;
create trigger partner_assignments_stamp_done before update of complete_from, complete_to on public.partner_assignments for each row execute function public.stamp_assignment_done();

-- Each person can only ever tick their own side.
create or replace function public.todo_to_assignment() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update partner_assignments set complete_to = new.complete
    where id = new.partner_assignment_id and to_user_id = new.user_id and complete_to is distinct from new.complete;
  update partner_assignments set complete_from = new.complete
    where id = new.partner_assignment_id and from_user_id = new.user_id and is_joint and complete_from is distinct from new.complete;
  return new;
end $$;
drop trigger if exists daily_todos_sync_assignment on public.daily_todos;
create trigger daily_todos_sync_assignment after update of complete on public.daily_todos for each row
  when (new.partner_assignment_id is not null and old.complete is distinct from new.complete) execute function public.todo_to_assignment();

drop trigger if exists weekly_tasks_sync_assignment on public.weekly_tasks;
create trigger weekly_tasks_sync_assignment after update of complete on public.weekly_tasks for each row
  when (new.partner_assignment_id is not null and old.complete is distinct from new.complete) execute function public.todo_to_assignment();

create or replace function public.assignment_to_todo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() = new.to_user_id then
    update daily_todos set complete = new.complete_to
      where partner_assignment_id = new.id and user_id = new.to_user_id and not archived and complete is distinct from new.complete_to;
    update weekly_tasks set complete = new.complete_to
      where partner_assignment_id = new.id and user_id = new.to_user_id and not archived and complete is distinct from new.complete_to;
  elsif auth.uid() = new.from_user_id then
    update daily_todos set complete = new.complete_from
      where partner_assignment_id = new.id and user_id = new.from_user_id and not archived and complete is distinct from new.complete_from;
    update weekly_tasks set complete = new.complete_from
      where partner_assignment_id = new.id and user_id = new.from_user_id and not archived and complete is distinct from new.complete_from;
  end if;
  return new;
end $$;
drop trigger if exists partner_assignments_sync_todo on public.partner_assignments;
create trigger partner_assignments_sync_todo after update of complete_from, complete_to on public.partner_assignments for each row execute function public.assignment_to_todo();
revoke execute on function public.todo_to_assignment(), public.assignment_to_todo() from public, anon, authenticated;

-- One thing two partners do together. Each person's own habit fills it in.
create table if not exists public.partner_challenges (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  partner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(title) between 1 and 120),
  per_week integer not null check (per_week between 1 and 7),
  creator_habit uuid references public.habits(id) on delete set null,
  partner_habit uuid references public.habits(id) on delete set null,
  joined boolean not null default false,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  check (created_by <> partner_id)
);
create unique index if not exists partner_challenges_one_open on public.partner_challenges (least(created_by, partner_id), greatest(created_by, partner_id)) where ended_at is null;
alter table public.partner_challenges enable row level security;
drop policy if exists "partner_challenges: both read" on public.partner_challenges;
create policy "partner_challenges: both read" on public.partner_challenges for select using (auth.uid() in (created_by, partner_id));
drop policy if exists "partner_challenges: start" on public.partner_challenges;
create policy "partner_challenges: start" on public.partner_challenges for insert with check (auth.uid() = created_by and is_accepted_partner(partner_id) and not joined);
drop policy if exists "partner_challenges: both change" on public.partner_challenges;
create policy "partner_challenges: both change" on public.partner_challenges for update using (auth.uid() in (created_by, partner_id)) with check (auth.uid() in (created_by, partner_id));
-- Who it's between never changes, and only the person asked can join.
create or replace function public.guard_partner_challenge() returns trigger language plpgsql set search_path = public as $$
begin
  if new.created_by <> old.created_by or new.partner_id <> old.partner_id then raise exception 'The two people cannot change'; end if;
  if new.joined and not old.joined and auth.uid() <> old.partner_id then raise exception 'Only the person asked can join'; end if;
  return new;
end $$;
drop trigger if exists partner_challenges_guard on public.partner_challenges;
create trigger partner_challenges_guard before update on public.partner_challenges for each row execute function public.guard_partner_challenge();
