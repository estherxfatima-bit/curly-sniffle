-- Phase 80: Business spaces
-- A space is one business team: its people, areas (Cleaning, Airbnb…), tasks,
-- money and files. Anyone can start their own space; nobody can see into a
-- space they aren't a member of, including accountability partners.
-- This repo is public: never put real business data in this file.

-- ── 1. Spaces, members, areas ────────────────────────────────────────────────
create table if not exists public.business_spaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) between 1 and 80),
  stale_days  int not null default 14 check (stale_days between 1 and 90),       -- a task counts as quiet after this
  stale_area_days int not null default 21 check (stale_area_days between 1 and 180), -- same, for projects and areas
  created_at  timestamptz not null default now()
);

create table if not exists public.business_members (
  space_id      uuid not null references public.business_spaces(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  display_name  text not null,
  role          text not null default 'member' check (role in ('owner', 'member')),
  notify_assigned boolean not null default true,
  notify_comments boolean not null default true,
  morning_alert   boolean not null default false, -- what's due, sent each morning
  auto_pull       boolean not null default false, -- put my due tasks in my day
  auto_pulled_on  date not null default '2000-01-01', -- so it happens once a day
  created_at    timestamptz not null default now(),
  primary key (space_id, user_id)
);
create index if not exists business_members_user_idx on public.business_members (user_id);

-- Security definer so policies can check membership without recursing.
create or replace function public.is_space_member(p_space uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.business_members where space_id = p_space and user_id = (select auth.uid()));
$$;
create or replace function public.is_space_owner(p_space uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.business_members where space_id = p_space and user_id = (select auth.uid()) and role = 'owner');
$$;

create table if not exists public.business_areas (
  id           uuid primary key default gen_random_uuid(),
  space_id     uuid not null references public.business_spaces(id) on delete cascade,
  name         text not null check (length(trim(name)) between 1 and 60),
  color        text not null default 'violet' check (color in ('green', 'blue', 'violet', 'gold', 'rose')),
  sort_order   int not null default 0,
  health       text not null default 'on_track' check (health in ('on_track', 'watch', 'stuck')),
  summary      text not null default '',
  focus        text not null default '',
  money_title  text,
  money_on_overview boolean not null default false,
  money_source text not null default '',
  updated_by   uuid references auth.users(id) on delete set null,
  updated_at   timestamptz not null default now(),
  unique (id, space_id)
);

-- Groups of tasks inside an area, in an order the team chooses (phases, clients…)
create table if not exists public.business_sections (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null,
  area_id     uuid not null,
  name        text not null check (length(trim(name)) between 1 and 80),
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  unique (id, area_id, space_id),
  foreign key (area_id, space_id) references public.business_areas(id, space_id) on delete cascade
);

-- A piece of work with a start and an end. Its tasks can come from any area.
create table if not exists public.business_projects (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null,
  area_id     uuid not null,
  name        text not null check (length(trim(name)) between 1 and 120),
  brief       text not null default '',
  owner_id    uuid, -- null = everyone
  status      text not null default 'active' check (status in ('planned', 'active', 'on_hold', 'done')),
  start_date  date,
  due_date    date,
  workflow    text[] not null default '{}', -- its own steps, such as Idea, Booked, Editing
  workflow_stage text,
  last_update_at timestamptz not null default now(),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (id, space_id),
  check (start_date is null or due_date is null or start_date <= due_date),
  check (workflow_stage is null or workflow_stage = any (workflow)),
  foreign key (area_id, space_id) references public.business_areas(id, space_id) on delete cascade,
  foreign key (space_id, owner_id) references public.business_members(space_id, user_id) on delete set null (owner_id)
);

-- What was said and decided. Tasks that come out of a meeting point back to it.
create table if not exists public.business_meetings (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.business_spaces(id) on delete cascade,
  area_id     uuid,
  project_id  uuid,
  title       text not null check (length(trim(title)) between 1 and 160),
  held_on     date not null,
  attendees   text not null default '', -- free text: clients aren't members
  notes       text not null default '' check (length(notes) <= 200000),
  decisions   text not null default '',
  created_by  uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  unique (id, space_id),
  foreign key (area_id, space_id) references public.business_areas(id, space_id) on delete set null (area_id),
  foreign key (project_id, space_id) references public.business_projects(id, space_id) on delete set null (project_id)
);

-- Thoughts that aren't tasks yet. Sorted = dealt with, whatever it became.
create table if not exists public.business_dumps (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.business_spaces(id) on delete cascade,
  body        text not null check (length(trim(body)) between 1 and 2000),
  sorted_at   timestamptz,
  created_by  uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

-- ── 2. Tasks, notes and links ────────────────────────────────────────────────
create table if not exists public.business_items (
  id            uuid primary key default gen_random_uuid(),
  space_id      uuid not null references public.business_spaces(id) on delete cascade,
  area_id       uuid not null,
  kind          text not null default 'task' check (kind in ('task', 'note', 'link')),
  title         text not null check (length(trim(title)) > 0),
  detail        text,
  url           text check (url is null or url ~* '^https?://'),
  owner_id      uuid, -- null = everyone
  collaborator_ids uuid[] not null default '{}',
  stage         text not null default 'todo' check (stage in ('todo', 'doing', 'waiting', 'done')),
  section_id    uuid,
  project_id    uuid,
  labels        text[] not null default '{}',
  start_date    date,
  due_date      date,
  follow_up_date date, -- when to chase something you're waiting on
  effort        text check (effort in ('small', 'medium', 'large')),
  is_milestone  boolean not null default false,
  priority_level text check (priority_level in ('urgent', 'high', 'medium', 'low')),
  repeats       text check (repeats in ('daily', 'weekly', 'fortnightly', 'monthly')),
  subtasks      jsonb not null default '[]'::jsonb,
  done          boolean not null default false,
  done_at       timestamptz,
  done_by       uuid references auth.users(id) on delete set null,
  last_update_at timestamptz not null default now(), -- last change that means something, not a tidy-up
  next_item_id  uuid, -- the next one, once a repeating task is done
  meeting_id    uuid, -- the meeting it came out of
  external_ref  text, -- id in the tool it was imported from
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, space_id),
  unique (space_id, external_ref),
  check (start_date is null or due_date is null or start_date <= due_date),
  foreign key (area_id, space_id) references public.business_areas(id, space_id) on delete cascade,
  foreign key (section_id, area_id, space_id) references public.business_sections(id, area_id, space_id) on delete set null (section_id),
  foreign key (project_id, space_id) references public.business_projects(id, space_id) on delete set null (project_id),
  foreign key (meeting_id, space_id) references public.business_meetings(id, space_id) on delete set null (meeting_id),
  foreign key (space_id, owner_id) references public.business_members(space_id, user_id) on delete set null (owner_id)
);
create index if not exists business_items_space_idx on public.business_items (space_id, done, due_date);

-- "item can't start until blocked_by is done". Both ends must share a space.
create table if not exists public.business_blockers (
  space_id    uuid not null,
  item_id     uuid not null,
  blocked_by  uuid not null,
  primary key (item_id, blocked_by),
  check (item_id <> blocked_by),
  foreign key (item_id, space_id)    references public.business_items(id, space_id) on delete cascade,
  foreign key (blocked_by, space_id) references public.business_items(id, space_id) on delete cascade
);

create table if not exists public.business_comments (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null,
  item_id     uuid not null,
  user_id     uuid references auth.users(id) on delete set null,
  body        text not null check (length(trim(body)) > 0),
  created_at  timestamptz not null default now(),
  foreign key (item_id, space_id) references public.business_items(id, space_id) on delete cascade
);
create index if not exists business_comments_item_idx on public.business_comments (item_id, created_at);

-- tasks: [{ "title", "detail", "day" }], day = days after the start
create table if not exists public.business_templates (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.business_spaces(id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  tasks       jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now()
);

-- A Google Sheet that stays the source of truth. Only the server writes the
-- summary (api/business-sync.js); people never retype it here.
create table if not exists public.business_sources (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null,
  area_id     uuid not null,
  name        text not null check (length(trim(name)) > 0),
  url         text not null check (url ~ '^https://docs\.google\.com/spreadsheets/'),
  sheet_id    text not null check (sheet_id ~ '^[A-Za-z0-9_-]{20,}$'),
  summary     jsonb,
  last_synced_at  timestamptz,
  last_attempt_at timestamptz,
  last_error  text,
  created_at  timestamptz not null default now(),
  unique (id, space_id),
  unique (space_id, sheet_id),
  foreign key (area_id, space_id) references public.business_areas(id, space_id) on delete cascade
);

-- ── 3. Numbers and money ─────────────────────────────────────────────────────
create table if not exists public.business_numbers (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null,
  area_id     uuid not null,
  label       text not null,
  value       text not null,
  source_id   uuid, -- read live from a sheet instead of typed in
  source_metric text,
  sort_order  int not null default 0,
  updated_at  timestamptz not null default now(),
  unique (area_id, label),
  foreign key (source_id, space_id) references public.business_sources(id, space_id) on delete set null (source_id),
  foreign key (area_id, space_id) references public.business_areas(id, space_id) on delete cascade
);

-- booked = still on the books, not final yet
create table if not exists public.business_months (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null,
  area_id     uuid not null,
  month       date not null check (extract(day from month) = 1),
  income      numeric(12,2) not null default 0,
  costs       numeric(12,2),
  booked      boolean not null default false,
  updated_at  timestamptz not null default now(),
  unique (area_id, month),
  foreign key (area_id, space_id) references public.business_areas(id, space_id) on delete cascade
);

-- Results that matter, counted by week: jobs booked, leads contacted, money in
create table if not exists public.business_outcomes (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null,
  area_id     uuid not null,
  name        text not null check (length(trim(name)) between 1 and 60),
  target      numeric(12,2),
  source_id   uuid,
  source_metric text,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  unique (id, space_id),
  foreign key (area_id, space_id) references public.business_areas(id, space_id) on delete cascade,
  foreign key (source_id, space_id) references public.business_sources(id, space_id) on delete set null (source_id)
);
create table if not exists public.business_outcome_weeks (
  space_id    uuid not null,
  outcome_id  uuid not null,
  week_start  date not null check (extract(isodow from week_start) = 1),
  value       numeric(12,2) not null,
  primary key (outcome_id, week_start),
  foreign key (outcome_id, space_id) references public.business_outcomes(id, space_id) on delete cascade
);

-- ── 3b. Checklists for routines ──────────────────────────────────────────────
-- Nothing is copied into each new day. What's due is worked out from the
-- schedule, and only what someone did about it is stored.
create table if not exists public.business_checklists (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.business_spaces(id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 80),
  user_id     uuid, -- set = personal, only they can see it; null = shared
  repeat_on   text not null default 'weekly' check (repeat_on in ('weekly', 'monthly', 'once')),
  weekdays    int[] not null default '{1,2,3,4,5,6,7}' check (weekdays <@ '{1,2,3,4,5,6,7}'), -- 1 = Monday
  month_day   int check (month_day between 1 and 31),
  on_date     date,
  paused      boolean not null default false,
  created_at  timestamptz not null default now(),
  unique (id, space_id),
  check (repeat_on <> 'weekly' or cardinality(weekdays) > 0),
  check (repeat_on <> 'monthly' or month_day is not null),
  check (repeat_on <> 'once' or on_date is not null),
  foreign key (space_id, user_id) references public.business_members(space_id, user_id) on delete cascade
);
create table if not exists public.business_checklist_items (
  id            uuid primary key default gen_random_uuid(),
  space_id      uuid not null,
  checklist_id  uuid not null,
  title         text not null check (length(trim(title)) > 0),
  owner_id      uuid,
  item_id       uuid, -- a real task: ticking here finishes it
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  unique (id, space_id),
  foreign key (checklist_id, space_id) references public.business_checklists(id, space_id) on delete cascade,
  foreign key (item_id, space_id) references public.business_items(id, space_id) on delete set null (item_id),
  foreign key (space_id, owner_id) references public.business_members(space_id, user_id) on delete set null (owner_id)
);
create table if not exists public.business_checklist_log (
  space_id    uuid not null,
  entry_id    uuid not null,
  for_date    date not null,
  status      text not null check (status in ('done', 'skipped', 'blocked', 'moved')),
  moved_to    date,
  note        text,
  user_id     uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  primary key (entry_id, for_date),
  check ((status = 'moved') = (moved_to is not null)),
  check (moved_to is null or moved_to > for_date),
  foreign key (entry_id, space_id) references public.business_checklist_items(id, space_id) on delete cascade
);

-- What came in from another tool, what was left out and why. The original file
-- is kept in the private bucket under <space_id>/imports/.
create table if not exists public.business_imports (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.business_spaces(id) on delete cascade,
  file_name   text not null,
  archive_path text not null,
  report      jsonb not null,
  created_by  uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

-- ── 4. Keep done / board column in step, and roll repeating tasks forward ────
create or replace function public.business_item_before_update()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_step interval;
  v_base date;
  v_next date;
  v_n int := 1;
begin
  if new.done is distinct from old.done and new.stage = old.stage then
    new.stage := case when new.done then 'done' else 'todo' end;
  elsif new.stage is distinct from old.stage then
    new.done := new.stage = 'done';
  end if;

  if (new.title, new.detail, new.stage, new.due_date, new.start_date, new.owner_id, new.follow_up_date, new.subtasks, new.project_id)
     is distinct from
     (old.title, old.detail, old.stage, old.due_date, old.start_date, old.owner_id, old.follow_up_date, old.subtasks, old.project_id) then
    new.last_update_at := now();
  end if;

  if new.done and not old.done then
    new.done_at := now();
    new.done_by := (select auth.uid());
    if new.repeats is not null then
      v_step := case new.repeats when 'daily' then interval '1 day' when 'weekly' then interval '7 days'
                                 when 'fortnightly' then interval '14 days' else interval '1 month' end;
      v_base := coalesce(new.due_date, current_date);
      v_next := (v_base + v_step)::date;
      while v_next <= current_date loop
        v_n := v_n + 1;
        v_next := (v_base + v_step * v_n)::date;
      end loop;
      insert into public.business_items
        (space_id, area_id, kind, title, detail, url, owner_id, section_id, project_id, labels, priority_level, effort, collaborator_ids, start_date, due_date, is_milestone, repeats, subtasks, created_by)
      values
        (new.space_id, new.area_id, new.kind, new.title, new.detail, new.url, new.owner_id, new.section_id, new.project_id, new.labels, new.priority_level, new.effort, new.collaborator_ids,
         case when new.start_date is not null then v_next - (v_base - new.start_date) end, v_next, new.is_milestone, new.repeats,
         coalesce((select jsonb_agg(s || '{"complete": false}'::jsonb) from jsonb_array_elements(new.subtasks) s), '[]'::jsonb),
         new.created_by)
      returning id into new.next_item_id;
      new.repeats := null; -- the next one carries the repeat, so re-ticking can't make copies
    end if;
  elsif not new.done then
    new.done_at := null;
    new.done_by := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists business_items_before_update on public.business_items;
create trigger business_items_before_update before update on public.business_items
  for each row execute function public.business_item_before_update();

-- Only people in the space can be collaborators, however the row is written.
create or replace function public.business_item_people()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.collaborator_ids := coalesce((select array_agg(distinct m.user_id) from public.business_members m
    where m.space_id = new.space_id and m.user_id = any (new.collaborator_ids) and m.user_id is distinct from new.owner_id), '{}');
  return new;
end;
$$;
drop trigger if exists business_items_people on public.business_items;
create trigger business_items_people before insert or update of collaborator_ids, owner_id on public.business_items
  for each row execute function public.business_item_people();

-- A comment is an update too.
create or replace function public.business_comment_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.business_items set last_update_at = now() where id = new.item_id;
  return null;
end;
$$;
drop trigger if exists business_comments_touch on public.business_comments;
create trigger business_comments_touch after insert on public.business_comments
  for each row execute function public.business_comment_touch();

create or replace function public.business_project_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.status, new.workflow_stage, new.due_date, new.brief, new.owner_id) is distinct from (old.status, old.workflow_stage, old.due_date, old.brief, old.owner_id) then
    new.last_update_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists business_projects_touch on public.business_projects;
create trigger business_projects_touch before update on public.business_projects
  for each row execute function public.business_project_touch();

-- ── 5. Tasks pulled into someone's day or week stay linked ───────────────────
alter table public.daily_todos  add column if not exists business_item_id uuid references public.business_items(id) on delete set null;
alter table public.weekly_tasks add column if not exists business_item_id uuid references public.business_items(id) on delete set null;
create index if not exists daily_todos_business_item_idx  on public.daily_todos (business_item_id)  where business_item_id is not null;
create index if not exists weekly_tasks_business_item_idx on public.weekly_tasks (business_item_id) where business_item_id is not null;

-- Runs as the person ticking (not security definer), so membership still applies.
create or replace function public.sync_business_item_done()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.business_items set done = coalesce(new.complete, false)
    where id = new.business_item_id and done is distinct from coalesce(new.complete, false);
  return null;
end;
$$;
drop trigger if exists daily_todos_sync_business on public.daily_todos;
create trigger daily_todos_sync_business after update of complete on public.daily_todos
  for each row when (new.business_item_id is not null and old.complete is distinct from new.complete)
  execute function public.sync_business_item_done();
drop trigger if exists weekly_tasks_sync_business on public.weekly_tasks;
create trigger weekly_tasks_sync_business after update of complete on public.weekly_tasks
  for each row when (new.business_item_id is not null and old.complete is distinct from new.complete)
  execute function public.sync_business_item_done();

-- And the other way: finishing, renaming or re-dating a business task updates
-- the copies in everyone's day and week. Security definer because those rows
-- belong to other people, so it only ever touches people still in the space.
-- A copy only moves if it was planned for the old due date; if someone planned
-- it for another day on purpose, that stays.
create or replace function public.sync_business_item_copies()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Europe/London')::date;
  v_who uuid[] := array(select user_id from public.business_members where space_id = new.space_id);
begin
  if new.done is distinct from old.done then
    update public.daily_todos set complete = new.done, completed_on = case when new.done then v_today end
      where business_item_id = new.id and user_id = any (v_who) and not coalesce(archived, false)
        and coalesce(complete, false) is distinct from new.done and (new.done or date >= v_today);
    update public.weekly_tasks set complete = new.done, completed_on = case when new.done then v_today end
      where business_item_id = new.id and user_id = any (v_who) and not coalesce(archived, false)
        and coalesce(complete, false) is distinct from new.done and (new.done or week_start >= date_trunc('week', v_today)::date);
    if new.done then
      insert into public.business_checklist_log (space_id, entry_id, for_date, status, user_id)
        select space_id, id, v_today, 'done', auth.uid() from public.business_checklist_items where item_id = new.id
        on conflict do nothing;
    else
      delete from public.business_checklist_log l using public.business_checklist_items e
        where e.item_id = new.id and l.entry_id = e.id and l.for_date = v_today and l.status = 'done';
    end if;
  end if;
  if new.next_item_id is distinct from old.next_item_id and new.next_item_id is not null then
    update public.business_checklist_items set item_id = new.next_item_id where item_id = new.id;
  end if;
  if new.title is distinct from old.title then
    update public.daily_todos  set text = new.title          where business_item_id = new.id and user_id = any (v_who) and not coalesce(complete, false);
    update public.weekly_tasks set specific_task = new.title where business_item_id = new.id and user_id = any (v_who) and not coalesce(complete, false);
  end if;
  if new.due_date is distinct from old.due_date and new.due_date is not null and not new.done then
    update public.daily_todos set date = new.due_date
      where business_item_id = new.id and user_id = any (v_who) and date = old.due_date and not coalesce(complete, false) and not coalesce(archived, false);
    update public.weekly_tasks set week_start = date_trunc('week', new.due_date)::date
      where business_item_id = new.id and user_id = any (v_who) and week_start = date_trunc('week', old.due_date)::date
        and not coalesce(complete, false) and not coalesce(archived, false);
  end if;
  return null;
end;
$$;
drop trigger if exists business_items_sync_copies on public.business_items;
create trigger business_items_sync_copies after update of done, stage, title, due_date on public.business_items
  for each row execute function public.sync_business_item_copies();

-- Ticking a checklist line that stands for a task finishes the task.
create or replace function public.sync_checklist_item()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_row public.business_checklist_log := coalesce(new, old);
  v_done boolean := tg_op <> 'DELETE' and new.status = 'done';
begin
  if tg_op = 'DELETE' and old.status <> 'done' then return null; end if;
  if tg_op <> 'DELETE' and not v_done then return null; end if;
  update public.business_items i set done = v_done
    from public.business_checklist_items e
    where e.id = v_row.entry_id and i.id = e.item_id and i.done is distinct from v_done;
  return null;
end;
$$;
drop trigger if exists business_checklist_log_sync on public.business_checklist_log;
create trigger business_checklist_log_sync after insert or update or delete on public.business_checklist_log
  for each row execute function public.sync_checklist_item();

-- Leaving a space takes its tasks out of that person's day and week too.
create or replace function public.business_member_left()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.daily_todos t using public.business_items i
    where t.business_item_id = i.id and i.space_id = old.space_id and t.user_id = old.user_id and not coalesce(t.complete, false);
  delete from public.weekly_tasks t using public.business_items i
    where t.business_item_id = i.id and i.space_id = old.space_id and t.user_id = old.user_id and not coalesce(t.complete, false);
  update public.daily_todos t set business_item_id = null from public.business_items i
    where t.business_item_id = i.id and i.space_id = old.space_id and t.user_id = old.user_id;
  update public.weekly_tasks t set business_item_id = null from public.business_items i
    where t.business_item_id = i.id and i.space_id = old.space_id and t.user_id = old.user_id;
  update public.business_items set collaborator_ids = array_remove(collaborator_ids, old.user_id)
    where space_id = old.space_id and old.user_id = any (collaborator_ids);
  return null;
end;
$$;
drop trigger if exists business_members_left on public.business_members;
create trigger business_members_left after delete on public.business_members
  for each row execute function public.business_member_left();

-- ── 6. Starting a space and adding people ────────────────────────────────────
create or replace function public.create_business_space(p_name text, p_display_name text, p_areas text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_space uuid;
  v_colors text[] := array['green', 'blue', 'gold', 'rose'];
  v_area text;
  v_i int := 0;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if (select count(*) from public.business_members where user_id = v_uid and role = 'owner') >= 10 then
    raise exception 'You already run 10 spaces';
  end if;
  insert into public.business_spaces (name) values (trim(p_name)) returning id into v_space;
  insert into public.business_members (space_id, user_id, display_name, role)
    values (v_space, v_uid, coalesce(nullif(trim(p_display_name), ''), 'Me'), 'owner');
  foreach v_area in array coalesce(p_areas[1:8], '{}') loop
    if length(trim(v_area)) > 0 then
      insert into public.business_areas (space_id, name, color, sort_order)
        values (v_space, trim(v_area), v_colors[1 + v_i % 4], v_i);
      v_i := v_i + 1;
    end if;
  end loop;
  insert into public.business_areas (space_id, name, color, sort_order, money_on_overview)
    values (v_space, 'Money & admin', 'violet', v_i, true);
  return v_space;
end;
$$;

-- Owners can only add someone who is already their accepted partner in the app.
create or replace function public.add_business_member(p_space uuid, p_user uuid, p_display_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_space_owner(p_space) then raise exception 'Only an owner can add people'; end if;
  if not public.is_accepted_partner(p_user) then raise exception 'Connect with them on the Partners page first'; end if;
  insert into public.business_members (space_id, user_id, display_name)
    values (p_space, p_user, coalesce(nullif(trim(p_display_name), ''), 'Partner'))
    on conflict do nothing;
end;
$$;

-- ── 7. Access rules ──────────────────────────────────────────────────────────
alter table public.business_spaces  enable row level security;
alter table public.business_members enable row level security;
drop policy if exists "business_spaces: member read" on public.business_spaces;
create policy "business_spaces: member read" on public.business_spaces
  for select to authenticated using (public.is_space_member(id));
drop policy if exists "business_spaces: owner rename" on public.business_spaces;
create policy "business_spaces: owner rename" on public.business_spaces
  for update to authenticated using (public.is_space_owner(id)) with check (public.is_space_owner(id));
drop policy if exists "business_members: member read" on public.business_members;
create policy "business_members: member read" on public.business_members
  for select to authenticated using (public.is_space_member(space_id));
-- Owners can remove members (not other owners); a member can leave.
drop policy if exists "business_members: remove" on public.business_members;
create policy "business_members: remove" on public.business_members
  for delete to authenticated using (role = 'member' and (public.is_space_owner(space_id) or user_id = (select auth.uid())));

do $$
declare t text;
begin
  foreach t in array array['business_areas', 'business_sections', 'business_projects', 'business_items', 'business_blockers', 'business_templates', 'business_numbers', 'business_months', 'business_sources', 'business_outcomes', 'business_outcome_weeks', 'business_imports', 'business_meetings', 'business_dumps'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s: members" on public.%I', t, t);
    execute format('create policy "%s: members" on public.%I for all to authenticated using (public.is_space_member(space_id)) with check (public.is_space_member(space_id))', t, t);
  end loop;
end $$;

drop policy if exists "business_members: own alerts" on public.business_members;
create policy "business_members: own alerts" on public.business_members
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Shared checklists are for the space; a personal one is for its owner only.
create or replace function public.can_use_checklist(p_list uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.business_checklists c join public.business_members m on m.space_id = c.space_id and m.user_id = (select auth.uid())
    where c.id = p_list and (c.user_id is null or c.user_id = (select auth.uid())));
$$;
create or replace function public.can_use_checklist_entry(p_entry uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.business_checklist_items e where e.id = p_entry and public.can_use_checklist(e.checklist_id));
$$;
alter table public.business_checklists enable row level security;
alter table public.business_checklist_items enable row level security;
alter table public.business_checklist_log enable row level security;
drop policy if exists "business_checklists: use" on public.business_checklists;
create policy "business_checklists: use" on public.business_checklists for all to authenticated
  using (public.is_space_member(space_id) and (user_id is null or user_id = (select auth.uid())))
  with check (public.is_space_member(space_id) and (user_id is null or user_id = (select auth.uid())));
drop policy if exists "business_checklist_items: use" on public.business_checklist_items;
create policy "business_checklist_items: use" on public.business_checklist_items for all to authenticated
  using (public.can_use_checklist(checklist_id)) with check (public.can_use_checklist(checklist_id));
drop policy if exists "business_checklist_log: use" on public.business_checklist_log;
create policy "business_checklist_log: use" on public.business_checklist_log for all to authenticated
  using (public.can_use_checklist_entry(entry_id)) with check (public.can_use_checklist_entry(entry_id) and user_id = (select auth.uid()));

alter table public.business_comments enable row level security;
drop policy if exists "business_comments: read" on public.business_comments;
create policy "business_comments: read" on public.business_comments
  for select to authenticated using (public.is_space_member(space_id));
drop policy if exists "business_comments: write own" on public.business_comments;
create policy "business_comments: write own" on public.business_comments
  for insert to authenticated with check (public.is_space_member(space_id) and user_id = (select auth.uid()));
drop policy if exists "business_comments: delete own" on public.business_comments;
create policy "business_comments: delete own" on public.business_comments
  for delete to authenticated using (public.is_space_member(space_id) and user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['business_spaces', 'business_members', 'business_areas', 'business_sections', 'business_projects', 'business_items', 'business_blockers', 'business_comments', 'business_templates', 'business_numbers', 'business_months', 'business_sources', 'business_outcomes', 'business_outcome_weeks', 'business_imports', 'business_meetings', 'business_dumps', 'business_checklists', 'business_checklist_items', 'business_checklist_log'] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke all on public.%I from authenticated', t);
  end loop;
end $$;
grant select on public.business_spaces, public.business_members, public.business_comments to authenticated;
grant update (name, stale_days, stale_area_days) on public.business_spaces to authenticated;
grant update (notify_assigned, notify_comments, morning_alert, auto_pull, auto_pulled_on) on public.business_members to authenticated;
grant select, delete on public.business_sources to authenticated;
grant insert (space_id, area_id, name, url, sheet_id) on public.business_sources to authenticated; -- never the summary
grant update (area_id, name) on public.business_sources to authenticated;
grant select, insert on public.business_imports to authenticated;
grant select, insert, update, delete on public.business_meetings, public.business_dumps, public.business_outcomes, public.business_outcome_weeks,
  public.business_checklists, public.business_checklist_items, public.business_checklist_log to authenticated;
grant delete on public.business_members, public.business_comments to authenticated;
grant insert on public.business_comments to authenticated;
grant select, insert, update, delete on public.business_areas, public.business_sections, public.business_projects, public.business_items, public.business_blockers,
  public.business_templates, public.business_numbers, public.business_months to authenticated;

revoke execute on function public.sync_business_item_copies(), public.business_member_left() from public, anon, authenticated;
revoke execute on function public.is_space_member(uuid), public.is_space_owner(uuid), public.can_use_checklist(uuid), public.can_use_checklist_entry(uuid),
  public.create_business_space(text, text, text[]), public.add_business_member(uuid, uuid, text) from public, anon;
grant execute on function public.is_space_member(uuid), public.is_space_owner(uuid), public.can_use_checklist(uuid), public.can_use_checklist_entry(uuid),
  public.create_business_space(text, text, text[]), public.add_business_member(uuid, uuid, text) to authenticated;

-- ── 8. Files: private bucket, path = <space_id>/<item_id>/<file> ─────────────
insert into storage.buckets (id, name, public, file_size_limit)
  values ('business-files', 'business-files', false, 10485760)
  on conflict (id) do update set public = false, file_size_limit = 10485760;

-- Compared as text so a malformed path is refused rather than raising an error.
create or replace function public.can_use_business_file(p_name text)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (
    select 1 from public.business_members
    where user_id = (select auth.uid()) and space_id::text = split_part(p_name, '/', 1)
  );
$$;
revoke execute on function public.can_use_business_file(text) from public, anon;
grant execute on function public.can_use_business_file(text) to authenticated;
drop policy if exists "business-files: members" on storage.objects;
create policy "business-files: members" on storage.objects
  for all to authenticated
  using (bucket_id = 'business-files' and public.can_use_business_file(name))
  with check (bucket_id = 'business-files' and public.can_use_business_file(name));
