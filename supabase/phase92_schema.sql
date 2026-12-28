-- Food: recipe cards, a week of meals, a shopping list made from it, and
-- planning with a partner. Only adds. The old meal notes and lists stay as they are.

alter table public.saved_meals
  add column if not exists meals text[] not null default '{}',          -- breakfast, lunch, dinner, snack, side
  add column if not exists effort smallint not null default 2,           -- 1 easy, 2 medium, 3 big cook
  add column if not exists minutes int,
  add column if not exists serves int,
  add column if not exists keeps_days smallint not null default 2,       -- how long leftovers last
  add column if not exists extras jsonb not null default '[]'::jsonb,    -- "sometimes" ingredients, same shape as ingredients
  add column if not exists steps jsonb not null default '[]'::jsonb,
  add column if not exists source_url text;
do $$ begin
  alter table public.saved_meals add constraint saved_meals_effort_check check (effort between 1 and 3);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.saved_meals add constraint saved_meals_keeps_check check (keeps_days between 0 and 7);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.saved_meals add constraint saved_meals_source_check check (source_url ~ '^https?://');
exception when duplicate_object then null; end $$;

-- People who plan food with each other. together: one week everyone can change,
-- kept under whoever started it. Otherwise each keeps their own week, and only
-- the shopping list is shared.
create table if not exists public.food_groups (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  together boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.food_members (
  group_id uuid not null references public.food_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create unique index if not exists food_members_one_group on public.food_members (user_id) where joined;

create table if not exists public.food_plan (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  slot text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  kind text not null default 'meal' check (kind in ('meal', 'leftovers', 'out', 'own')),
  meal_id uuid references public.saved_meals(id) on delete set null,
  cooked text check (cooked ~ '^\d{4}-\d{2}-\d{2}/[a-z]+$'),   -- leftovers: the day and meal they came from
  title text not null check (char_length(title) between 1 and 160),
  extras jsonb not null default '[]'::jsonb,
  people smallint not null default 1 check (people between 1 and 12),
  created_at timestamptz not null default now(),
  unique (user_id, day, slot)
);

create table if not exists public.food_shop (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  item_key text not null check (char_length(item_key) between 1 and 160),
  label text check (char_length(label) <= 160),   -- only for things you typed in yourself
  done boolean not null default false,
  have boolean not null default false,
  unique (user_id, week_start, item_key)
);

-- What each person thinks of a recipe. Never shared.
create table if not exists public.food_tastes (
  user_id uuid not null references auth.users(id) on delete cascade,
  meal_id uuid not null references public.saved_meals(id) on delete cascade,
  favourite boolean not null default false,
  never boolean not null default false,
  skip_until date,
  primary key (user_id, meal_id)
);

-- Who can see and change whose. These read the member list without tripping
-- over its own rules.
create or replace function public.in_food_group(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.food_members m where m.group_id = p_group and m.user_id = auth.uid());
$$;
create or replace function public.shares_food(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.food_members a join public.food_members b on b.group_id = a.group_id
    where a.user_id = auth.uid() and a.joined and b.user_id = p_user and b.joined);
$$;
create or replace function public.keeps_our_food(p_user uuid, p_plan boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.food_members m join public.food_groups g on g.id = m.group_id
    where m.user_id = auth.uid() and m.joined and g.created_by = p_user and (g.together or not p_plan));
$$;

alter table public.food_groups enable row level security;
alter table public.food_members enable row level security;
alter table public.food_plan enable row level security;
alter table public.food_shop enable row level security;
alter table public.food_tastes enable row level security;

drop policy if exists "food_groups: see" on public.food_groups;
create policy "food_groups: see" on public.food_groups for select to authenticated using (public.in_food_group(id));
drop policy if exists "food_members: see" on public.food_members;
create policy "food_members: see" on public.food_members for select to authenticated using (public.in_food_group(group_id));

drop policy if exists "food_plan: see" on public.food_plan;
create policy "food_plan: see" on public.food_plan for select to authenticated using (user_id = auth.uid() or public.shares_food(user_id));
drop policy if exists "food_plan: add" on public.food_plan;
create policy "food_plan: add" on public.food_plan for insert to authenticated with check (user_id = auth.uid() or public.keeps_our_food(user_id, true));
drop policy if exists "food_plan: change" on public.food_plan;
create policy "food_plan: change" on public.food_plan for update to authenticated using (user_id = auth.uid() or public.keeps_our_food(user_id, true)) with check (user_id = auth.uid() or public.keeps_our_food(user_id, true));
drop policy if exists "food_plan: remove" on public.food_plan;
create policy "food_plan: remove" on public.food_plan for delete to authenticated using (user_id = auth.uid() or public.keeps_our_food(user_id, true));

drop policy if exists "food_shop: all" on public.food_shop;
create policy "food_shop: all" on public.food_shop for all to authenticated using (user_id = auth.uid() or public.keeps_our_food(user_id, false)) with check (user_id = auth.uid() or public.keeps_our_food(user_id, false));
drop policy if exists "food_tastes: owner" on public.food_tastes;
create policy "food_tastes: owner" on public.food_tastes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Recipes stay yours to change. People you plan with can read them.
drop policy if exists "saved_meals: people you plan with" on public.saved_meals;
create policy "saved_meals: people you plan with" on public.saved_meals for select to authenticated using (public.shares_food(user_id));

-- Asking, answering, changing how you share, and stopping.
create or replace function public.food_ask(p_user uuid, p_together boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); g uuid;
begin
  if me is null or p_user = me or not public.is_accepted_partner(p_user) then raise exception 'You can only plan food with one of your partners.'; end if;
  select group_id into g from public.food_members where user_id = me and joined;
  if g is null then
    insert into public.food_groups (created_by, together) values (me, p_together) returning id into g;
    insert into public.food_members (group_id, user_id, joined) values (g, me, true);
  end if;
  insert into public.food_members (group_id, user_id) values (g, p_user) on conflict do nothing;
  return g;
end $$;
create or replace function public.food_answer(p_group uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.food_members where group_id = p_group and user_id = me and not joined) then raise exception 'That invite has gone.'; end if;
  if p_yes then
    if exists (select 1 from public.food_members where user_id = me and joined) then raise exception 'You already plan food with someone. Stop that first.'; end if;
    update public.food_members set joined = true where group_id = p_group and user_id = me;
    -- Meals already planned now feed one more.
    update public.food_plan f set people = least(f.people + 1, 12) from public.food_groups g
      where g.id = p_group and g.together and f.user_id = g.created_by and f.day >= current_date;
  else
    delete from public.food_members where group_id = p_group and user_id = me;
    delete from public.food_groups g where g.id = p_group and (select count(*) from public.food_members m where m.group_id = g.id) < 2;
  end if;
end $$;
create or replace function public.food_mode(p_together boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare g uuid; n int;
begin
  select group_id into g from public.food_members where user_id = auth.uid() and joined;
  update public.food_groups set together = p_together where id = g and together <> p_together;
  if not found then return; end if;
  -- The meals ahead now feed everyone, or just whoever's week it is.
  select count(*) - 1 into n from public.food_members where group_id = g and joined;
  update public.food_plan f set people = least(12, greatest(1, f.people + case when p_together then n else -n end)) from public.food_groups x
    where x.id = g and f.user_id = x.created_by and f.day >= current_date;
end $$;
create or replace function public.food_leave() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); g uuid;
begin
  select group_id into g from public.food_members where user_id = me and joined;
  if g is null then return; end if;
  update public.food_plan f set people = greatest(1, f.people - case when x.created_by = me then (select count(*) from public.food_members m where m.group_id = g and m.joined)::int - 1 else 1 end)
    from public.food_groups x where x.id = g and x.together and f.user_id = x.created_by and f.day >= current_date;
  if exists (select 1 from public.food_groups where id = g and created_by = me) then delete from public.food_groups where id = g; return; end if;
  delete from public.food_members where group_id = g and user_id = me;
  if (select count(*) from public.food_members where group_id = g) < 2 then delete from public.food_groups where id = g; end if;
end $$;

revoke all on function public.in_food_group(uuid), public.shares_food(uuid), public.keeps_our_food(uuid, boolean), public.food_ask(uuid, boolean), public.food_answer(uuid, boolean), public.food_mode(boolean), public.food_leave() from public, anon;
grant execute on function public.in_food_group(uuid), public.shares_food(uuid), public.keeps_our_food(uuid, boolean), public.food_ask(uuid, boolean), public.food_answer(uuid, boolean), public.food_mode(boolean), public.food_leave() to authenticated;
revoke all on public.food_groups, public.food_members, public.food_plan, public.food_shop, public.food_tastes from anon;
grant select on public.food_groups, public.food_members to authenticated;
grant select, insert, update, delete on public.food_plan, public.food_shop, public.food_tastes to authenticated;
