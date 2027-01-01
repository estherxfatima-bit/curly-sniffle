-- Already run on the live database on 31 December 2026, as phase101 on its own branch.
-- Beauty calendar: plan the next time for a routine, keep the days it was done,
-- and plan looks with pictures. Only adds.
alter table public.wellness_routines
  add column if not exists planned_for date,
  add column if not exists done_dates date[] not null default '{}';
update public.wellness_routines set done_dates = array[last_done_date] where last_done_date is not null and done_dates = '{}';

-- Wherever a routine is ticked, the day is kept and the plan it met is cleared.
create or replace function public.keep_routine_days() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.last_done_date is not null and not (new.last_done_date = any(new.done_dates)) then new.done_dates := new.done_dates || new.last_done_date; end if;
    return new;
  end if;
  if new.last_done_date is distinct from old.last_done_date then
    -- Going back means the later day was a mistake or was undone.
    if old.last_done_date is not null and (new.last_done_date is null or new.last_done_date < old.last_done_date) then new.done_dates := array_remove(new.done_dates, old.last_done_date); end if;
    if new.last_done_date is not null and not (new.last_done_date = any(new.done_dates)) then new.done_dates := new.done_dates || new.last_done_date; end if;
    if new.last_done_date is not null and (old.last_done_date is null or new.last_done_date > old.last_done_date) and new.planned_for is not distinct from old.planned_for then new.planned_for := null; end if;
  end if;
  return new;
end $$;
revoke all on function public.keep_routine_days() from public, anon, authenticated;
drop trigger if exists keep_routine_days on public.wellness_routines;
create trigger keep_routine_days before insert or update on public.wellness_routines for each row execute function public.keep_routine_days();

create table if not exists public.wellness_looks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  kind text not null default 'Hair',
  starts date,                                                       -- empty means it's an idea
  ends date,
  pictures jsonb not null default '[]'::jsonb check (jsonb_typeof(pictures) = 'array'),
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  check (ends is null or (starts is not null and ends >= starts))
);
create index if not exists wellness_looks_user on public.wellness_looks (user_id, starts);
alter table public.wellness_looks enable row level security;
drop policy if exists "wellness_looks: owner" on public.wellness_looks;
create policy "wellness_looks: owner" on public.wellness_looks for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.wellness_looks from anon;
grant select, insert, update, delete on public.wellness_looks to authenticated;
