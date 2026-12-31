-- Share your recipes or your books with one partner at a time. They can look,
-- and add things to their own page. Nothing else on those pages is shared, and
-- stopping (or ending the partnership) hides them again.
create table if not exists public.partner_shares (
  owner_id   uuid not null references auth.users(id) on delete cascade,
  viewer_id  uuid not null references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('recipes', 'books')),
  created_at timestamptz not null default now(),
  primary key (owner_id, viewer_id, kind),
  check (owner_id <> viewer_id)
);
create index if not exists partner_shares_viewer_idx on public.partner_shares (viewer_id);
alter table public.partner_shares enable row level security;

drop policy if exists "partner_shares: see" on public.partner_shares;
create policy "partner_shares: see" on public.partner_shares
  for select to authenticated using ((select auth.uid()) in (owner_id, viewer_id));
drop policy if exists "partner_shares: share mine" on public.partner_shares;
create policy "partner_shares: share mine" on public.partner_shares
  for insert to authenticated with check (owner_id = (select auth.uid()) and public.is_accepted_partner(viewer_id));
drop policy if exists "partner_shares: stop" on public.partner_shares;
create policy "partner_shares: stop" on public.partner_shares
  for delete to authenticated using (owner_id = (select auth.uid()));

revoke all on public.partner_shares from anon, authenticated;
grant select, insert, delete on public.partner_shares to authenticated;

drop policy if exists "saved_meals: shared with you" on public.saved_meals;
create policy "saved_meals: shared with you" on public.saved_meals
  for select to authenticated using (
    exists (select 1 from public.partner_shares s where s.owner_id = saved_meals.user_id and s.viewer_id = (select auth.uid()) and s.kind = 'recipes')
    and public.is_accepted_partner(user_id));

-- Books keep private things in the same row (notes, ratings, the page you're
-- on), so partners never read the table. This hands over only what's shared.
create or replace function public.books_shared_with_me()
returns table (id uuid, owner_id uuid, ol_key text, title text, author text, cover_url text, status text, pages int, about text, genres text[])
language sql stable security definer set search_path = '' as $$
  select b.id, b.user_id, b.ol_key, b.title, b.author, b.cover_url, b.status, b.pages::int, b.about, b.genres
  from public.partner_shares s
  join public.books b on b.user_id = s.owner_id
  where s.viewer_id = auth.uid() and s.kind = 'books' and public.is_accepted_partner(s.owner_id)
    and b.status in ('reading', 'wishlist', 'completed')
  order by b.created_at desc;
$$;
revoke all on function public.books_shared_with_me() from public, anon;
grant execute on function public.books_shared_with_me() to authenticated;
