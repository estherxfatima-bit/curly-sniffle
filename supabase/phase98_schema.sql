-- Food: figures for one portion, and what's already in the kitchen. Only adds.
alter table public.saved_meals add column if not exists nutrition jsonb check (jsonb_typeof(nutrition) = 'object');

create table if not exists public.food_fridge (
  user_id uuid not null references auth.users(id) on delete cascade,
  item text not null check (char_length(item) between 1 and 60),
  created_at timestamptz not null default now(),
  primary key (user_id, item)
);
alter table public.food_fridge enable row level security;
drop policy if exists "food_fridge: all" on public.food_fridge;
create policy "food_fridge: all" on public.food_fridge for all to authenticated using (user_id = auth.uid() or public.keeps_our_food(user_id, false)) with check (user_id = auth.uid() or public.keeps_our_food(user_id, false));
revoke all on public.food_fridge from anon;
grant select, insert, update, delete on public.food_fridge to authenticated;
