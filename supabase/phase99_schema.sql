-- Books: which page you're on, and how many there are. Only adds.
alter table public.books
  add column if not exists page  integer check (page >= 0),
  add column if not exists pages integer check (pages > 0);
