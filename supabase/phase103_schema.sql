-- A shared transaction can now count only your share of it (e.g. your 50%
-- of a bill split with someone), instead of the whole amount.
alter table pending_transactions add column if not exists shared_pct numeric(5,2) not null default 100;
alter table variable_expenses add column if not exists shared_total_amount numeric(12,2);
