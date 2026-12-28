-- Food: a recipe's cost, 1 to 3, for when the app's rough guess is wrong. Only adds.
alter table public.saved_meals add column if not exists cost smallint check (cost between 1 and 3);
