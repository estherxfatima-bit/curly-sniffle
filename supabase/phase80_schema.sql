-- Phase 80: shared Business hub
-- One space that every business member reads and writes together, unlike the
-- rest of the app where rows belong to a single user. Access is by membership
-- (business_members), NOT by accountability partner, so other partners never
-- see it. Members are added by hand in the SQL editor:
--   insert into business_members (user_id, display_name) values ('<uuid>', 'Name');
-- This repo is public: never put real business data in this file.

create table if not exists public.business_members (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  display_name  text not null,
  created_at    timestamptz not null default now()
);

create or replace function public.is_business_member()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (select 1 from public.business_members where user_id = (select auth.uid()));
$$;
revoke execute on function public.is_business_member() from public, anon;
grant execute on function public.is_business_member() to authenticated;

-- Where each area is at
create table if not exists public.business_status (
  area        text primary key check (area in ('cleaning', 'airbnb', 'company')),
  health      text not null default 'on_track' check (health in ('on_track', 'watch', 'stuck')),
  summary     text not null default '',
  focus       text not null default '',
  updated_by  uuid references auth.users(id) on delete set null,
  updated_at  timestamptz not null default now()
);

-- To-dos, things to keep in mind, and links
create table if not exists public.business_items (
  id          uuid primary key default gen_random_uuid(),
  area        text not null check (area in ('cleaning', 'airbnb', 'company')),
  kind        text not null default 'task' check (kind in ('task', 'note', 'link')),
  title       text not null,
  detail      text,
  url         text check (url is null or url ~* '^https?://'),
  owner_id    uuid references public.business_members(user_id) on delete set null, -- null = both
  due_date    date,
  pressing    boolean not null default false,
  done        boolean not null default false,
  done_at     timestamptz,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists business_items_open_idx on public.business_items (done, area, due_date);

-- Headline numbers, typed in or refreshed by a scheduled job
create table if not exists public.business_numbers (
  id          uuid primary key default gen_random_uuid(),
  area        text not null check (area in ('cleaning', 'airbnb', 'company')),
  label       text not null,
  value       text not null,
  sort_order  int not null default 0,
  updated_at  timestamptz not null default now(),
  unique (area, label)
);

alter table public.business_members enable row level security;
alter table public.business_status  enable row level security;
alter table public.business_items   enable row level security;
alter table public.business_numbers enable row level security;

-- Members can see who else is in, but nobody can add themselves from the app.
drop policy if exists "business_members: member read" on public.business_members;
create policy "business_members: member read" on public.business_members
  for select to authenticated using ((select public.is_business_member()));

drop policy if exists "business_status: members" on public.business_status;
create policy "business_status: members" on public.business_status
  for all to authenticated using ((select public.is_business_member())) with check ((select public.is_business_member()));

drop policy if exists "business_items: members" on public.business_items;
create policy "business_items: members" on public.business_items
  for all to authenticated using ((select public.is_business_member())) with check ((select public.is_business_member()));

drop policy if exists "business_numbers: members" on public.business_numbers;
create policy "business_numbers: members" on public.business_numbers
  for all to authenticated using ((select public.is_business_member())) with check ((select public.is_business_member()));

revoke all on public.business_members, public.business_status, public.business_items, public.business_numbers from anon;
grant select on public.business_members to authenticated;
grant select, insert, update, delete on public.business_status, public.business_items, public.business_numbers to authenticated;
