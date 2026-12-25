-- Phase 86: a to-do added from a nudge remembers which nudge it came from, so it
-- can be labelled in the daily list and isn't added twice.
alter table public.daily_todos add column if not exists from_nudge text;
