-- Disposable only. Use the same identity claims and roles as PostgREST.
create schema auth;
create function auth.jwt() returns jsonb language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true),'')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select (auth.jwt()->>'sub')::uuid
$$;
grant usage on schema auth to authenticated,anon;
grant select on public.profiles, public.projects to authenticated;
grant select on public.projects to anon;
alter table public.profiles enable row level security;
alter table public.projects enable row level security;

insert into profiles values
('00000000-0000-4000-8000-000000000002','editor'),
('00000000-0000-4000-8000-000000000003','editor'),
('00000000-0000-4000-8000-000000000004','viewer'),
('00000000-0000-4000-8000-000000000005','viewer');

-- Synthetic identifiers. Deliberately begin with an unverified directory
-- import and an existing personal plan. The review must keep that edition ID.
insert into convention_catalog(id,slug,series_slug,name,edition_year,start_date,end_date,timezone,date_precision)
values ('10000000-0000-4000-8000-000000000010','ane-winter','ane','Anthro New England',
        2027,'2027-01-14','2027-01-17','America/New_York','date_only');
insert into events(id,title,event_type,start_at,owner_user_id)
values ('10000000-0000-4000-8000-000000000020','Personal plan','convention','2027-01-14T15:00Z',
        '00000000-0000-4000-8000-000000000001');
insert into con_preps(event_id,catalog_id,notes)
values ('10000000-0000-4000-8000-000000000020','10000000-0000-4000-8000-000000000010','Private');
