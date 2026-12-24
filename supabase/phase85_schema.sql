-- Phase 85: who does which kind of work, set once per company:
-- [{ name, owner_id }]. A task's kind of work is kept as one of its labels.
-- Only owners can change it (the existing "owner rename" policy on spaces).
alter table public.business_spaces add column if not exists roles jsonb not null default '[]'
  check (jsonb_typeof(roles) = 'array');
grant update (roles) on public.business_spaces to authenticated;
