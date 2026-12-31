-- Let a partner see your recipes without planning food together. They can look
-- and save their own copy. Your week, shopping list, kitchen and favourites
-- stay yours, and stopping (or ending the partnership) hides the recipes again.
create table if not exists public.recipe_shares (
  owner_id   uuid not null references auth.users(id) on delete cascade,
  viewer_id  uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, viewer_id),
  check (owner_id <> viewer_id)
);
create index if not exists recipe_shares_viewer_idx on public.recipe_shares (viewer_id);
alter table public.recipe_shares enable row level security;

drop policy if exists "recipe_shares: see" on public.recipe_shares;
create policy "recipe_shares: see" on public.recipe_shares
  for select to authenticated using ((select auth.uid()) in (owner_id, viewer_id));
drop policy if exists "recipe_shares: share mine" on public.recipe_shares;
create policy "recipe_shares: share mine" on public.recipe_shares
  for insert to authenticated with check (owner_id = (select auth.uid()) and public.is_accepted_partner(viewer_id));
drop policy if exists "recipe_shares: stop" on public.recipe_shares;
create policy "recipe_shares: stop" on public.recipe_shares
  for delete to authenticated using (owner_id = (select auth.uid()));

revoke all on public.recipe_shares from anon, authenticated;
grant select, insert, delete on public.recipe_shares to authenticated;

drop policy if exists "saved_meals: shared with you" on public.saved_meals;
create policy "saved_meals: shared with you" on public.saved_meals
  for select to authenticated using (
    exists (select 1 from public.recipe_shares s where s.owner_id = saved_meals.user_id and s.viewer_id = (select auth.uid()))
    and public.is_accepted_partner(user_id));
