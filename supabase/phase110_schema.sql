-- The new Content page: filming and posting days, who has it, what it's waiting for. Only adds.
alter table public.content_ideas
  add column if not exists film_on date,
  add column if not exists post_on date,
  add column if not exists sent_on date,
  add column if not exists needs text check (char_length(needs) <= 200),
  add column if not exists posted_where text check (char_length(posted_where) <= 60),
  add column if not exists part int check (part between 1 and 200);
