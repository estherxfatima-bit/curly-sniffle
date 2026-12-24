-- Phase 85: roles. Which kinds of work a business has, who does each one, and
-- which section it goes in: [{ id, name, owner_id, section_id, words }].
-- A task's kind of work is kept as one of its labels.
alter table public.business_areas add column if not exists roles jsonb not null default '[]'
  check (jsonb_typeof(roles) = 'array');
