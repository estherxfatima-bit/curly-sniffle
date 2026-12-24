-- Phase 84: giving someone a task is a request they can accept or send back.
-- asked_by = who gave it, for as long as the owner hasn't answered. Empty for
-- everything already in there, so nobody gets a backlog of requests.
alter table public.business_items add column if not exists asked_by uuid references auth.users(id) on delete set null;
alter table public.business_items add column if not exists asked_at timestamptz;

create or replace function public.business_item_asked()
returns trigger language plpgsql set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    -- The next copy of a repeating task, and imports, aren't requests.
    new.asked_by := case when new.owner_id <> v_me and new.external_ref is null and pg_trigger_depth() = 1 then v_me end;
  elsif new.owner_id is distinct from old.owner_id then
    -- Handing it back to whoever asked is an answer, not a new request.
    new.asked_by := case when new.owner_id <> v_me and not (new.owner_id is not distinct from old.asked_by and old.owner_id = v_me) then v_me end;
  elsif new.asked_by is distinct from old.asked_by and (new.asked_by is not null or old.owner_id is distinct from v_me) then
    new.asked_by := old.asked_by; -- only the person asked can answer, and nobody can fake a request
  end if;
  if new.done or new.stage = 'done' then new.asked_by := null; end if;
  new.asked_at := case when new.asked_by is null then null when tg_op = 'UPDATE' and new.asked_by is not distinct from old.asked_by and new.owner_id is not distinct from old.owner_id then old.asked_at else now() end;
  return new;
end;
$$;
revoke execute on function public.business_item_asked() from public, anon, authenticated;
create or replace trigger business_items_asked before insert or update on public.business_items
  for each row execute function public.business_item_asked();
