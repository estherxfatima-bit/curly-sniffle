-- Habits: a small version for low days, resting ones you've put down for now
-- (their history stays), and habits that tick themselves from other pages.
alter table public.habits add column if not exists resting boolean not null default false;
alter table public.habits add column if not exists small text check (char_length(small) <= 60);
alter table public.habits add column if not exists follows text check (follows in ('water', 'gym', 'run', 'reading'));
alter table public.habit_logs add column if not exists small boolean not null default false;

create or replace function public.tick_following_habits() returns trigger
language plpgsql set search_path = '' as $$
declare what text; which_day date;
begin
  if tg_table_name = 'wellness_logs' then
    if coalesce(new.hydration_ml, 0) >= 2000 then
      if tg_op = 'UPDATE' then
        if coalesce(old.hydration_ml, 0) >= 2000 then return null; end if;
      end if;
      what := 'water'; which_day := new.log_date;
    end if;
  elsif tg_table_name = 'workout_logs' then
    if not coalesce(new.planned, false) and lower(new.type) in ('gym', 'run') then
      what := lower(new.type); which_day := new.log_date;
    end if;
  elsif coalesce(new.page, 0) > coalesce(old.page, 0) then
    what := 'reading'; which_day := (now() at time zone 'Europe/London')::date;
  end if;
  if what is not null and which_day is not null then
    insert into public.habit_logs (user_id, habit_id, log_date)
      select h.user_id, h.id, which_day from public.habits h
      where h.user_id = new.user_id and h.follows = what and not h.resting
      on conflict (user_id, habit_id, log_date) do nothing;
  end if;
  return null;
end $$;
revoke all on function public.tick_following_habits() from public, anon, authenticated;

drop trigger if exists tick_from_water on public.wellness_logs;
create trigger tick_from_water after insert or update of hydration_ml on public.wellness_logs
  for each row execute function public.tick_following_habits();
drop trigger if exists tick_from_moving on public.workout_logs;
create trigger tick_from_moving after insert or update of planned, type on public.workout_logs
  for each row execute function public.tick_following_habits();
drop trigger if exists tick_from_reading on public.books;
create trigger tick_from_reading after update of page on public.books
  for each row execute function public.tick_following_habits();
