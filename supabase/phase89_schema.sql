-- Phase 89: Finance. Safe to run more than once. Nothing is deleted.

-- Fields the app already sends that this database never got. Without them, editing
-- or settling a debt, notes on a to-do and tomorrow's priorities are refused.
alter table public.debts add column if not exists settled_at timestamptz;
alter table public.debts add column if not exists due_reminder_lead_days integer not null default 3;
alter table public.daily_todos add column if not exists notes text;
alter table public.daily_todos add column if not exists pinned boolean not null default false;

-- Bills get the day of the month they leave your account.
alter table public.fixed_expenses add column if not exists due_day integer;
do $$ begin
  alter table public.fixed_expenses add constraint fixed_expenses_due_day check (due_day between 1 and 31);
exception when duplicate_object then null; end $$;
update public.debts set category = 'A person' where category = 'Borrowing';

-- Things you want, held for 48 hours. Only you can see them.
create table if not exists public.money_waits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  amount numeric(12,2) not null check (amount > 0),
  category text,
  created_at timestamptz not null default now(),
  decide_at timestamptz not null default now() + interval '48 hours',
  outcome text check (outcome in ('bought', 'skipped')),
  decided_at timestamptz
);
alter table public.money_waits enable row level security;
drop policy if exists "money_waits: owner" on public.money_waits;
create policy "money_waits: owner" on public.money_waits for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.money_waits to authenticated;

-- A goal can follow a debt or a savings pot. The goal holds only a percentage,
-- because a partner can read goals and must never see an amount.
alter table public.goals add column if not exists debt_id uuid references public.debts(id) on delete set null;
alter table public.goals add column if not exists savings_account_id uuid references public.savings_accounts(id) on delete set null;

create or replace function public.money_goal_percent(p_user uuid, p_debt uuid, p_pot uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select case
    when p_debt is not null then (select case when settled_at is not null or current_balance <= 0 then 100
      else greatest(0, least(99, floor(100 * (greatest(coalesce(original_balance, 0), current_balance) - current_balance) / greatest(coalesce(original_balance, 0), current_balance)))) end
      from debts where id = p_debt and user_id = p_user)
    when p_pot is not null then (select case when coalesce(target_amount, 0) <= 0 then 0 when current_balance >= target_amount then 100
      else greatest(0, floor(100 * current_balance / target_amount)) end from savings_accounts where id = p_pot and user_id = p_user)
  end
$$;
revoke all on function public.money_goal_percent(uuid, uuid, uuid) from public, anon, authenticated;

create or replace function public.set_money_goal() returns trigger language plpgsql security definer set search_path = public as $$
declare pct numeric;
begin
  if new.debt_id is null and new.savings_account_id is null then return new; end if;
  pct := money_goal_percent(new.user_id, new.debt_id, new.savings_account_id);
  if pct is null then raise exception 'That debt or pot is not yours'; end if;
  new.tracking_type := 'metric'; new.metric_target := 100; new.metric_unit := '%'; new.metric_current := pct;
  return new;
end $$;
drop trigger if exists goals_money on public.goals;
create trigger goals_money before insert or update on public.goals for each row execute function public.set_money_goal();

create or replace function public.move_money_goal() returns trigger language plpgsql security definer set search_path = public as $$
declare debt uuid := case when tg_table_name = 'debts' then new.id end; pot uuid := case when tg_table_name = 'savings_accounts' then new.id end; pct numeric;
begin
  pct := money_goal_percent(new.user_id, debt, pot);
  update goals set metric_current = pct, updated_at = now(), last_progress_at = case when pct > coalesce(metric_current, 0) then now() else last_progress_at end
    where user_id = new.user_id and (debt_id = debt or savings_account_id = pot) and metric_current is distinct from pct;
  return null;
end $$;
drop trigger if exists debts_move_goal on public.debts;
create trigger debts_move_goal after update on public.debts for each row execute function public.move_money_goal();
drop trigger if exists savings_move_goal on public.savings_accounts;
create trigger savings_move_goal after update on public.savings_accounts for each row execute function public.move_money_goal();
revoke all on function public.set_money_goal() from public, anon, authenticated;
revoke all on function public.move_money_goal() from public, anon, authenticated;

-- The percentage a partner sees no longer counts moving your own money as spending.
create or replace function public.get_partner_budget_adherence(p_user_id uuid) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare v_month text := to_char(now(), 'YYYY-MM'); v_budget numeric; v_spent numeric;
begin
  if not is_accepted_partner(p_user_id) then return null; end if;
  if not exists (select 1 from user_sharing_settings where user_id = p_user_id and share_finance) then return null; end if;
  select amount into v_budget from budgets where user_id = p_user_id and category is null and month_year = v_month limit 1;
  if coalesce(v_budget, 0) = 0 then
    select amount into v_budget from budgets where user_id = p_user_id and category is null and month_year = 'default' limit 1;
  end if;
  if coalesce(v_budget, 0) = 0 then return null; end if;
  select coalesce(sum(amount), 0) into v_spent from variable_expenses where user_id = p_user_id and to_char(date, 'YYYY-MM') = v_month and not is_transfer;
  return round((v_spent / v_budget) * 100, 1);
end $$;
