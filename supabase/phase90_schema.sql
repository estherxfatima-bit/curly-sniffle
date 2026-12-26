-- Phase 90: a section can belong to one project, as it does in Asana. Without a
-- project it belongs to the whole business, as before. Safe to run more than once.
-- Nothing is deleted and nothing existing changes.
alter table public.business_sections add column if not exists project_id uuid;
do $$ begin
  alter table public.business_sections add constraint business_sections_project_fkey
    foreign key (project_id, space_id) references public.business_projects(id, space_id) on delete cascade;
exception when duplicate_object then null; end $$;
create index if not exists business_sections_project_idx on public.business_sections (project_id) where project_id is not null;

-- Each project can have its own colour. Without one it uses its business's colour.
alter table public.business_projects add column if not exists color text;
do $$ begin
  alter table public.business_projects add constraint business_projects_color_check check (color ~ '^#[0-9a-f]{6}$');
exception when duplicate_object then null; end $$;

-- And its own symbol, by name.
alter table public.business_projects add column if not exists icon text;
do $$ begin
  alter table public.business_projects add constraint business_projects_icon_check check (icon ~ '^[a-z]{1,20}$');
exception when duplicate_object then null; end $$;
