-- A payment spotted in an import can be marked as paying off a debt (picking
-- which one) instead of forced into a spending category. It's then recorded
-- as a debt repayment and reduces that debt's balance, the same as paying it
-- off manually on the Debts tab — never counted as everyday spending.
alter table pending_transactions add column if not exists is_debt_payment boolean not null default false;
alter table pending_transactions add column if not exists debt_id uuid references debts(id) on delete set null;
