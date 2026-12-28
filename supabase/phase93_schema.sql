-- Wellness: sleep in the daily check-in, and more room on a routine. Only adds.
alter table public.wellness_logs add column if not exists sleep_hours numeric;
do $$ begin
  alter table public.wellness_logs add constraint wellness_logs_sleep_check check (sleep_hours between 0 and 24);
exception when duplicate_object then null; end $$;

alter table public.wellness_routines
  add column if not exists area text,                               -- Hair, Skin, Body, Appointments
  add column if not exists minutes int,
  add column if not exists steps jsonb not null default '[]'::jsonb,
  add column if not exists products jsonb not null default '[]'::jsonb,
  add column if not exists before_days smallint,                    -- e.g. 3 days before, stop retinol
  add column if not exists before_note text,
  add column if not exists after_days smallint,
  add column if not exists after_note text;
