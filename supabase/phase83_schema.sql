-- Phase 83: each business gets its own picture and its own brain dump.
-- Widget layouts use the existing dashboard_layout table (view = 'business:<id>').
alter table public.business_areas add column if not exists picture text
  check (picture in ('home', 'clean', 'money', 'shop', 'studio', 'van')); -- null = picked from the name

alter table public.business_dumps add column if not exists area_id uuid; -- null = not about one business
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'business_dumps_area_fkey') then
    alter table public.business_dumps add constraint business_dumps_area_fkey
      foreign key (area_id, space_id) references public.business_areas(id, space_id) on delete set null (area_id);
  end if;
end $$;
