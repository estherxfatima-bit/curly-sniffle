-- Phase 80: Finance redesign — staged review for statement/screenshot imports,
-- transfer/shared-cost flags, split transactions, and import undo.
--
-- Everything here is additive: new tables, and new *nullable* columns with
-- safe defaults on variable_expenses. No existing row is touched, no column
-- is dropped or renamed, and every new flag defaults to its current
-- (pre-feature) behaviour — e.g. is_transfer defaults to false, so existing
-- expenses keep counting as spending exactly as before.
--
-- Why a staging table: statement/screenshot imports now go through a review
-- step (confirm account + date range, edit categories, mark transfers/split/
-- shared costs, resolve duplicates) before anything lands in
-- variable_expenses. pending_transactions holds that in-progress review;
-- committing an import moves rows from there into variable_expenses and
-- marks the batch 'committed'. Nothing is ever written to variable_expenses
-- without that explicit confirm step.

-- 1. One row per upload (a CSV file, or a batch of screenshot photos).
create table if not exists transaction_imports (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references auth.users(id) on delete cascade not null,
  source           text not null check (source in ('statement_csv', 'screenshot')),
  file_name        text,
  account_label    text,              -- free text the user types/confirms, e.g. "Joint account" — never a hardcoded account list
  date_range_start date,
  date_range_end   date,
  status           text not null default 'pending_review'
                    check (status in ('pending_review', 'committed', 'cancelled', 'undone')),
  transaction_count int not null default 0,
  created_at       timestamptz default now(),
  committed_at     timestamptz,
  undone_at        timestamptz
);
alter table transaction_imports enable row level security;
drop policy if exists "transaction_imports: owner" on transaction_imports;
create policy "transaction_imports: owner" on transaction_imports
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists transaction_imports_user_idx on transaction_imports (user_id, status);

-- 2. Staged rows awaiting review, before they become real expenses.
create table if not exists pending_transactions (
  id                 uuid primary key default gen_random_uuid(),
  import_id          uuid references transaction_imports(id) on delete cascade not null,
  user_id            uuid references auth.users(id) on delete cascade not null,
  date               date not null,
  description        text not null,
  amount             numeric(12,2) not null,
  category           text not null default 'Other',
  excluded           boolean not null default false,  -- not imported if left checked off
  is_transfer        boolean not null default false,   -- pot top-up / account transfer — never counted as spending
  is_shared          boolean not null default false,   -- flagged as shared/reimbursable
  shared_note        text,
  splits             jsonb,              -- [{ amount, category }, ...] when the user splits one row into several
  duplicate_of       uuid,               -- id of the matching variable_expenses row, if any
  duplicate_of_pending uuid references pending_transactions(id) on delete set null,
  duplicate_confidence text check (duplicate_confidence in ('exact', 'likely')),
  field_confidence   jsonb,              -- for screenshot OCR: { date: 'certain'|'uncertain', amount: ..., description: ... }
  source_hash        text not null,      -- fingerprint of (date, amount, description) for cheap re-import detection
  created_at         timestamptz default now()
);
alter table pending_transactions enable row level security;
drop policy if exists "pending_transactions: owner" on pending_transactions;
create policy "pending_transactions: owner" on pending_transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists pending_transactions_import_idx on pending_transactions (import_id);

-- 3. Flags on the real expense table so transfers/shared costs can be told
--    apart from ordinary spending, and so a committed import can be undone.
alter table variable_expenses add column if not exists import_id uuid references transaction_imports(id) on delete set null;
alter table variable_expenses add column if not exists is_transfer boolean not null default false;
alter table variable_expenses add column if not exists is_shared boolean not null default false;
alter table variable_expenses add column if not exists shared_note text;
alter table variable_expenses add column if not exists split_group_id uuid;
alter table variable_expenses add column if not exists account_label text;
create index if not exists variable_expenses_import_idx on variable_expenses (import_id);
