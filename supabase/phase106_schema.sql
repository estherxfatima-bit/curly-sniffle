-- Your day by energy. A to-do can be marked easy, medium or big, and a big cook can
-- move to another day for everyone who shares that week. Only adds.
alter table public.daily_todos add column if not exists effort text check (effort in ('easy', 'medium', 'big'));
alter table public.food_plan add column if not exists cook_on date;
-- Already there if the beauty calendar's file has been run.
alter table public.wellness_routines add column if not exists planned_for date;
