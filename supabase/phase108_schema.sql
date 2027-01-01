-- Timed reminders on a to-do. Only adds.
-- remind_before is how many minutes before its time. The rest is worked out here,
-- so moving the to-do or changing its time always moves the reminder too.
alter table public.daily_todos add column if not exists remind_before int check (remind_before between 0 and 1440);
alter table public.daily_todos add column if not exists remind_tz text;
alter table public.daily_todos add column if not exists remind_at timestamptz;
alter table public.daily_todos add column if not exists reminded_at timestamptz;
create index if not exists daily_todos_remind on public.daily_todos(remind_at) where remind_at is not null and reminded_at is null;

create or replace function public.set_todo_reminder() returns trigger language plpgsql set search_path = '' as $$
declare due timestamptz; was timestamptz := case when tg_op = 'UPDATE' then old.remind_at end;
begin
  if new.remind_before is null or new.date is null or new.scheduled_time is null or new.scheduled_time !~ '^([01]?\d|2[0-3]):[0-5]\d' then
    new.remind_at := null; new.reminded_at := null; return new;
  end if;
  if new.remind_tz is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = new.remind_tz) then new.remind_tz := 'Europe/London'; end if;
  due := (new.date + substring(new.scheduled_time from '^\d{1,2}:\d\d')::time) at time zone new.remind_tz;
  new.remind_at := due - make_interval(mins => new.remind_before);
  if new.remind_at is distinct from was then
    -- Set too late to be any use: nothing is sent. Set just before: it's sent straight away.
    new.reminded_at := case when due < now() - interval '1 minute' then now() end;
  end if;
  return new;
end $$;
drop trigger if exists set_todo_reminder on public.daily_todos;
create trigger set_todo_reminder before insert or update of date, scheduled_time, remind_before, remind_tz on public.daily_todos for each row execute function public.set_todo_reminder();

-- Where the timer calls, and the password it uses. Nobody signed in can read it.
create table if not exists public.app_timer (id int primary key default 1 check (id = 1), url text not null, secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));
alter table public.app_timer enable row level security;
revoke all on public.app_timer from anon, authenticated;

-- Looks every minute, and only calls Life OS when something is due.
create or replace function public.send_due_reminders() returns void language plpgsql security definer set search_path = '' as $$
declare t record;
begin
  if not exists (select 1 from public.daily_todos where remind_at <= now() and remind_at > now() - interval '2 hours' and reminded_at is null and not coalesce(complete, false) and not coalesce(archived, false)) then return; end if;
  select url, secret into t from public.app_timer where id = 1;
  if t.url is null then return; end if;
  perform net.http_post(url := t.url || '/api/cron?job=reminders', headers := jsonb_build_object('Content-Type', 'application/json', 'x-timer', t.secret), body := '{}'::jsonb, timeout_milliseconds := 20000);
end $$;
revoke all on function public.send_due_reminders() from public, anon, authenticated;

-- Run once on the live database, with the real address in place of the one here:
--   create extension if not exists pg_cron; create extension if not exists pg_net;
--   insert into public.app_timer (url) values ('https://YOUR-APP') on conflict (id) do update set url = excluded.url;
--   select cron.schedule('todo-reminders', '* * * * *', 'select public.send_due_reminders()');
