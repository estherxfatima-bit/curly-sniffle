-- Phase 85: who does which kind of work, set separately for each business:
-- [{ name, owner_id }]. It only decides who a task is suggested for.
alter table public.business_areas add column if not exists roles jsonb not null default '[]'
  check (jsonb_typeof(roles) = 'array');
