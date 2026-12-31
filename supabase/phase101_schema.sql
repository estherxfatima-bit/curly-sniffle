-- A plain activity log for business tasks, like Asana's task history:
-- created, edited (which fields, old -> new), completed, reopened, duplicated.
-- Shown alongside comments on the task, oldest first.
create table if not exists public.business_activity (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null,
  item_id     uuid not null,
  user_id     uuid references auth.users(id) on delete set null,
  kind        text not null check (kind in ('created', 'edited', 'completed', 'reopened', 'duplicated')),
  detail      jsonb not null default '{}'::jsonb, -- e.g. { "changes": [{ "field": "Due", "from": "...", "to": "..." }] }
  created_at  timestamptz not null default now(),
  foreign key (item_id, space_id) references public.business_items(id, space_id) on delete cascade
);
create index if not exists business_activity_item_idx on public.business_activity (item_id, created_at);

alter table public.business_activity enable row level security;
drop policy if exists "business_activity: read" on public.business_activity;
create policy "business_activity: read" on public.business_activity
  for select to authenticated using (public.is_space_member(space_id));
drop policy if exists "business_activity: write own" on public.business_activity;
create policy "business_activity: write own" on public.business_activity
  for insert to authenticated with check (public.is_space_member(space_id) and user_id = (select auth.uid()));

revoke all on public.business_activity from anon;
revoke all on public.business_activity from authenticated;
grant select, insert on public.business_activity to authenticated;
