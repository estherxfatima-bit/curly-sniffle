-- Phase 78: goal system upgrades
--   1. Must-do milestones (up to 3 per quarter, enforced in the UI)
--   2. Minimum version of a goal for low-energy weeks
--   3. Last-progress timestamp on goals, for stall alerts
--   4. Opportunity log (creative enquiries, business leads)

-- 1. Must-do flag on milestones
alter table milestones add column if not exists is_must_do boolean not null default false;

-- 2. Low-energy minimum for a goal
alter table goals add column if not exists minimum_action text;

-- 3. When a goal last moved (milestone or task added/ticked, metric updated)
alter table goals add column if not exists last_progress_at timestamptz;
update goals set last_progress_at = coalesce(updated_at, created_at) where last_progress_at is null;

-- 4. Opportunity log
create table if not exists opportunities (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references auth.users(id) on delete cascade not null,
  title            text not null,
  kind             text not null default 'Creative', -- Creative | Business | Career | Other
  contact          text,
  channel          text,                              -- where it came from: TikTok, email, referral…
  status           text not null default 'enquiry'
                   check (status in ('enquiry', 'talking', 'proposal', 'trial', 'won', 'lost')),
  value            numeric,
  next_action      text,
  next_action_date date,
  notes            text,
  created_at       timestamptz default now(),
  updated_at       timestamptz default now()
);
alter table opportunities enable row level security;
drop policy if exists "opportunities: owner" on opportunities;
create policy "opportunities: owner" on opportunities
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists opportunities_user_idx on opportunities (user_id, status);
