-- Books: what each one is about and its genres. Only adds.
alter table public.books
  add column if not exists about    text check (char_length(about) <= 6000),
  add column if not exists about_ai boolean not null default false,
  add column if not exists genres   text[] check (cardinality(genres) <= 6);
