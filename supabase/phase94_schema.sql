-- 1. Asking a partner to plan food failed: this check couldn't find the partners
-- table when it was called from a function with a locked-down search path.
alter function public.is_accepted_partner(uuid) set search_path = public;

-- 2. A goal can follow an investment too, as well as a debt or a savings pot.
alter table public.investments add column if not exists target_amount numeric;
alter table public.goals add column if not exists investment_id uuid references public.investments(id) on delete set null;

create or replace function public.investment_goal_percent(p_user uuid, p_investment uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select case when coalesce(target_amount, 0) <= 0 then 0 when current_value >= target_amount then 100
    else greatest(0, floor(100 * current_value / target_amount)) end
  from investments where id = p_investment and user_id = p_user
$$;
revoke all on function public.investment_goal_percent(uuid, uuid) from public, anon, authenticated;

create or replace function public.set_money_goal() returns trigger language plpgsql security definer set search_path = public as $$
declare pct numeric;
begin
  if new.debt_id is null and new.savings_account_id is null and new.investment_id is null then return new; end if;
  if num_nonnulls(new.debt_id, new.savings_account_id, new.investment_id) > 1 then raise exception 'A goal can only follow one thing'; end if;
  pct := case when new.investment_id is not null then investment_goal_percent(new.user_id, new.investment_id) else money_goal_percent(new.user_id, new.debt_id, new.savings_account_id) end;
  if pct is null then raise exception 'That debt, pot or investment is not yours'; end if;
  new.tracking_type := 'metric'; new.metric_target := 100; new.metric_unit := '%'; new.metric_current := pct;
  return new;
end $$;

create or replace function public.move_investment_goal() returns trigger language plpgsql security definer set search_path = public as $$
declare pct numeric := investment_goal_percent(new.user_id, new.id);
begin
  update goals set metric_current = pct, updated_at = now(), last_progress_at = case when pct > coalesce(metric_current, 0) then now() else last_progress_at end
    where user_id = new.user_id and investment_id = new.id and metric_current is distinct from pct;
  return null;
end $$;
drop trigger if exists investments_move_goal on public.investments;
create trigger investments_move_goal after update on public.investments for each row execute function public.move_investment_goal();
revoke all on function public.move_investment_goal() from public, anon, authenticated;
