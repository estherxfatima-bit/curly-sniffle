-- Phase 79: bank statement import for variable expenses
--   1. expense_category_rules: learned merchant-keyword -> category mappings,
--      built up as the user corrects categories during an import (or never,
--      if they're happy leaving things as "Other").
--   2. import_hash on variable_expenses: a stable fingerprint of
--      (date, amount, description) so re-importing the same statement, or an
--      overlapping date range from a new export, doesn't create duplicates.

create table if not exists expense_category_rules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users(id) on delete cascade not null,
  keyword     text not null, -- normalized merchant keyword, e.g. "TESCO STORES"
  category    text not null,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now(),
  unique (user_id, keyword)
);
alter table expense_category_rules enable row level security;
drop policy if exists "expense_category_rules: owner" on expense_category_rules;
create policy "expense_category_rules: owner" on expense_category_rules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table variable_expenses add column if not exists import_hash text;
create unique index if not exists variable_expenses_import_hash_idx
  on variable_expenses (user_id, import_hash) where import_hash is not null;
