-- Phase 80: Business spaces
-- A space is one business team: its people, areas (Cleaning, Airbnb…), tasks,
-- money and files. Anyone can start their own space; nobody can see into a
-- space they aren't a member of, including accountability partners.
-- This repo is public: never put real business data in this file.

-- ── 1. Spaces, members, areas ────────────────────────────────────────────────
create table if not exists public.business_spaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) between 1 and 80),
  created_at  timestamptz not null default now()
);

create table if not exists public.business_members (
  space_id      uuid not null references public.business_spaces(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  display_name  text not null,
  role          text not null default 'member' check (role in ('owner', 'member')),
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
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (id, space_id),
  check (start_date is null or due_date is null or start_date <= due_date),
  foreign key (area_id, space_id) references public.business_areas(id, space_id) on delete cascade,
  foreign key (space_id, owner_id) references public.business_members(space_id, user_id) on delete set null (owner_id)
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
  stage         text not null default 'todo' check (stage in ('todo', 'doing', 'waiting', 'done')),
  section_id    uuid,
  project_id    uuid,
  labels        text[] not null default '{}',
  start_date    date,
  due_date      date,
  is_milestone  boolean not null default false,
  priority_level text check (priority_level in ('urgent', 'high', 'medium', 'low')),
  repeats       text check (repeats in ('daily', 'weekly', 'fortnightly', 'monthly')),
  subtasks      jsonb not null default '[]'::jsonb,
  done          boolean not null default false,
  done_at       timestamptz,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, space_id),
  check (start_date is null or due_date is null or start_date <= due_date),
  foreign key (area_id, space_id) references public.business_areas(id, space_id) on delete cascade,
  foreign key (section_id, area_id, space_id) references public.business_sections(id, area_id, space_id) on delete set null (section_id),
  foreign key (project_id, space_id) references public.business_projects(id, space_id) on delete set null (project_id),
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

-- ── 3. Numbers and money ─────────────────────────────────────────────────────
create table if not exists public.business_numbers (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null,
  area_id     uuid not null,
  label       text not null,
  value       text not null,
  sort_order  int not null default 0,
  updated_at  timestamptz not null default now(),
  unique (area_id, label),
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

  if new.done and not old.done then
    new.done_at := now();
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
        (space_id, area_id, kind, title, detail, url, owner_id, section_id, project_id, labels, priority_level, start_date, due_date, is_milestone, repeats, subtasks, created_by)
      values
        (new.space_id, new.area_id, new.kind, new.title, new.detail, new.url, new.owner_id, new.section_id, new.project_id, new.labels, new.priority_level,
         case when new.start_date is not null then v_next - (v_base - new.start_date) end, v_next, new.is_milestone, new.repeats,
         coalesce((select jsonb_agg(s || '{"complete": false}'::jsonb) from jsonb_array_elements(new.subtasks) s), '[]'::jsonb),
         new.created_by);
      new.repeats := null; -- the next one carries the repeat, so re-ticking can't make copies
    end if;
  elsif not new.done then
    new.done_at := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists business_items_before_update on public.business_items;
create trigger business_items_before_update before update on public.business_items
  for each row execute function public.business_item_before_update();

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
  foreach t in array array['business_areas', 'business_sections', 'business_projects', 'business_items', 'business_blockers', 'business_templates', 'business_numbers', 'business_months'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s: members" on public.%I', t, t);
    execute format('create policy "%s: members" on public.%I for all to authenticated using (public.is_space_member(space_id)) with check (public.is_space_member(space_id))', t, t);
  end loop;
end $$;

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
  foreach t in array array['business_spaces', 'business_members', 'business_areas', 'business_sections', 'business_projects', 'business_items', 'business_blockers', 'business_comments', 'business_templates', 'business_numbers', 'business_months'] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke all on public.%I from authenticated', t);
  end loop;
end $$;
grant select on public.business_spaces, public.business_members, public.business_comments to authenticated;
grant update (name) on public.business_spaces to authenticated;
grant delete on public.business_members, public.business_comments to authenticated;
grant insert on public.business_comments to authenticated;
grant select, insert, update, delete on public.business_areas, public.business_sections, public.business_projects, public.business_items, public.business_blockers,
  public.business_templates, public.business_numbers, public.business_months to authenticated;

revoke execute on function public.is_space_member(uuid), public.is_space_owner(uuid),
  public.create_business_space(text, text, text[]), public.add_business_member(uuid, uuid, text) from public, anon;
grant execute on function public.is_space_member(uuid), public.is_space_owner(uuid),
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
