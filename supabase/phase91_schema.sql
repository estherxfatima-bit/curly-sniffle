-- A budget can start on payday instead of the 1st. The day is kept with your
-- Finance settings (dashboard_layout, view 'money', "starts": 1 to 31, where 31
-- means the last day). A budget that starts after the 15th is named after the
-- month it mostly covers. Nothing here changes anything already saved.
create or replace function public.budget_period(p_starts int, p_today date, out first_day date, out last_day date, out month_key text)
language plpgsql immutable set search_path = public as $$
declare s int := greatest(1, least(31, coalesce(p_starts, 1))); m date := date_trunc('month', p_today)::date; here date; named date;
begin
  here := least(m + s - 1, (m + interval '1 month')::date - 1);
  if p_today < here then m := (m - interval '1 month')::date; end if;
  first_day := least(m + s - 1, (m + interval '1 month')::date - 1);
  named := (m + interval '1 month')::date;
  last_day := least(named + s - 1, (named + interval '1 month')::date - 1) - 1;
  month_key := to_char(case when s > 15 then named else m end, 'YYYY-MM');
end $$;

-- How much of their budget a partner has used, and how far through it they are.
-- Percentages only, and only if they've switched sharing on.
create or replace function public.get_partner_budget(p_user_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t date := (now() at time zone 'Europe/London')::date; p record; v_starts text; v_budget numeric; v_spent numeric;
begin
  if not is_accepted_partner(p_user_id) then return null; end if;
  if not exists (select 1 from user_sharing_settings where user_id = p_user_id and share_finance) then return null; end if;
  select card_order -> 0 ->> 'starts' into v_starts from dashboard_layout where user_id = p_user_id and view = 'money';
  select * into p from budget_period(case when v_starts ~ '^[0-9]{1,2}$' then v_starts::int else 1 end, t);
  select amount into v_budget from budgets where user_id = p_user_id and category is null and month_year = p.month_key limit 1;
  if coalesce(v_budget, 0) = 0 then
    select amount into v_budget from budgets where user_id = p_user_id and category is null and month_year = 'default' limit 1;
  end if;
  if coalesce(v_budget, 0) = 0 then return null; end if;
  select coalesce(sum(amount), 0) into v_spent from variable_expenses where user_id = p_user_id and date between p.first_day and p.last_day and not is_transfer;
  return jsonb_build_object('used', round((v_spent / v_budget) * 100), 'gone', round((t - p.first_day + 1) * 100.0 / (p.last_day - p.first_day + 1)));
end $$;
revoke all on function public.budget_period(int, date) from public, anon;
revoke all on function public.get_partner_budget(uuid) from public, anon;
grant execute on function public.get_partner_budget(uuid) to authenticated;
