-- What the assistant knows about someone, as a list they can see and change.
-- Only ever theirs: no partner can read it. Only adds.
create table if not exists public.assistant_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  topic text not null default 'you' check (topic in ('you', 'business', 'goals', 'help', 'month')),
  body text not null check (char_length(body) between 1 and 900),
  why text check (char_length(why) <= 300),
  -- asked: waiting for a yes. kept: used in answers. no: turned down, so it isn't suggested again.
  status text not null default 'kept' check (status in ('asked', 'kept', 'no')),
  month text check (month ~ '^\d{4}-\d\d$'),
  replaces uuid references public.assistant_notes(id) on delete set null,
  checked_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists assistant_notes_user on public.assistant_notes(user_id, status);
alter table public.assistant_notes enable row level security;
drop policy if exists "assistant_notes: own rows" on public.assistant_notes;
create policy "assistant_notes: own rows" on public.assistant_notes for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.assistant_notes from anon;
grant select, insert, update, delete on public.assistant_notes to authenticated;

-- Who the monthly read is switched on for. People can see their own row, and only
-- the owner of Life OS can add one, from the database.
create table if not exists public.assistant_monthly (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.assistant_monthly enable row level security;
drop policy if exists "assistant_monthly: see your own" on public.assistant_monthly;
create policy "assistant_monthly: see your own" on public.assistant_monthly for select to authenticated using (auth.uid() = user_id);
revoke all on public.assistant_monthly from anon, authenticated;
grant select on public.assistant_monthly to authenticated;
