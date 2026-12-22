-- Requires Supabase Auth and the v31.2 Convention Directory. No planning writes.
begin;
create table public.pending_editions (
  user_id uuid not null references auth.users(id) on delete cascade,
  edition_id uuid references public.convention_editions(id) on delete cascade,
  -- A search for a missing year is not a canonical edition.
  series_id uuid references public.convention_series(id) on delete cascade,
  lookup_year integer check (lookup_year between 1900 and 2200),
  selection text generated always as
    (coalesce(edition_id::text, 'lookup:' || series_id::text || ':' || lookup_year::text)) stored,
  pending boolean not null default true,
  primary key (user_id, selection),
  check ((edition_id is not null and series_id is null and lookup_year is null)
      or (edition_id is null and series_id is not null and lookup_year is not null))
);
-- A canceled selection remains false so an older device cannot re-import it.
alter table public.pending_editions enable row level security;
revoke all on public.pending_editions from public, anon, authenticated, service_role;
grant select, insert, update on public.pending_editions to service_role;
notify pgrst, 'reload schema';
commit;
