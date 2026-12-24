-- Phase 83: a cover photo and a status for each business, and a brain dump per business.
-- Only adds empty fields. The app works before and after it runs.
-- Widget layouts use the existing dashboard_layout table (view = 'business:<id>').
alter table public.business_areas add column if not exists cover text; -- file in the private business-files bucket
alter table public.business_areas add column if not exists status text not null default 'active'
  check (status in ('active', 'background', 'idea', 'paused'));

alter table public.business_dumps add column if not exists area_id uuid; -- null = not about one business
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'business_dumps_area_fkey') then
    alter table public.business_dumps add constraint business_dumps_area_fkey
      foreign key (area_id, space_id) references public.business_areas(id, space_id) on delete set null (area_id);
  end if;
end $$;
