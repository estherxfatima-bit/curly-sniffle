-- Phase 90: a section can belong to one project, as it does in Asana. Without a
-- project it belongs to the whole business, as before. Safe to run more than once.
-- Nothing is deleted and nothing existing changes.
alter table public.business_sections add column if not exists project_id uuid;
do $$ begin
  alter table public.business_sections add constraint business_sections_project_fkey
    foreign key (project_id, space_id) references public.business_projects(id, space_id) on delete cascade;
exception when duplicate_object then null; end $$;
create index if not exists business_sections_project_idx on public.business_sections (project_id) where project_id is not null;
