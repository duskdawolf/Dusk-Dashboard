-- R1, additive and transactional. Requires the base projects/profiles policies,
-- Supabase Auth and ALPHA_V31_2_CONVENTION_DIRECTORY_RUN_THIS.sql.
-- Apply once in isolation. No seed, personal deployment, provider or reset writes.
begin;

create table public.project_deployments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  edition_id uuid not null references public.convention_editions(id) on delete restrict,
  operator_id uuid references public.profiles(id) on delete restrict,
  active boolean not null default true,
  visibility text not null default 'private' check (visibility in ('private','unlisted','public')),
  unique (project_id, edition_id),
  check (active or visibility = 'private')
);
create index project_deployments_edition_idx on public.project_deployments(edition_id);
create index project_deployments_operator_idx on public.project_deployments(operator_id);

-- Standalone project activity OR one edition link. No redundant parent IDs.
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete restrict,
  project_deployment_id uuid references public.project_deployments(id) on delete restrict,
  title text not null check (length(btrim(title)) between 1 and 200),
  starts_at timestamptz,
  ends_at timestamptz,
  room text check (length(room) <= 240),
  submission text not null default 'draft'
    check (submission in ('draft','submitted','accepted','declined','cancelled')),
  audience text not null default 'pending' check (audience in ('pending','all','restricted')),
  visibility text not null default 'private' check (visibility in ('private','unlisted','public')),
  check (num_nonnulls(project_id, project_deployment_id) = 1),
  check ((starts_at is null and ends_at is null and visibility = 'private')
    or (starts_at is not null and ends_at is not null and isfinite(starts_at)
        and isfinite(ends_at) and ends_at > starts_at)),
  check (visibility = 'private' or (submission = 'accepted' and audience <> 'pending'))
);
create index sessions_project_idx on public.sessions(project_id, starts_at, id);
create index sessions_deployment_idx on public.sessions(project_deployment_id, starts_at, id);

-- One current assignment per court within a session. No scoring permissions yet.
create table public.session_referees (
  session_id uuid not null references public.sessions(id) on delete restrict,
  court text not null check (court = btrim(court) and length(court) between 1 and 60),
  referee_id uuid not null references public.profiles(id) on delete restrict,
  active boolean not null default true,
  primary key (session_id, court)
);
create index session_referees_profile_idx on public.session_referees(referee_id);

alter table public.project_deployments enable row level security;
alter table public.sessions enable row level security;
alter table public.session_referees enable row level security;
revoke all on public.project_deployments, public.sessions, public.session_referees
  from public, anon, authenticated;

-- Supabase supplies the request identity. Never accept an actor or role parameter.
create function public.project_operator_role() returns text
language sql stable security invoker set search_path = '' as $$
  select role from public.profiles
  where id = (select auth.uid()) and role in ('admin','editor')
    and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'
$$;
revoke all on function public.project_operator_role() from public, anon;
grant execute on function public.project_operator_role() to authenticated;

-- Take shared locks so a concurrent directory correction cannot pass between
-- validation and the commit of a new or reactivated link.
create function public.check_project_activation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.active then
    perform 1 from public.projects p join public.convention_editions e on e.id = new.edition_id
      where p.id = new.project_id and p.status = 'active'
        and e.verification_status = 'official' and e.verified_at is not null
        and e.status = 'scheduled' and e.start_at is not null and isfinite(e.start_at)
      for share of p,e;
    if not found then
      raise exception 'Active project and scheduled official edition required' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.check_project_activation() from public, anon, authenticated;
create trigger check_project_activation before insert or update on public.project_deployments
  for each row execute function public.check_project_activation();

create function public.activate_project_deployment(p_project_id uuid, p_edition_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare link_id uuid;
begin
  if public.project_operator_role() is distinct from 'admin' then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  insert into public.project_deployments(project_id, edition_id)
    values (p_project_id, p_edition_id)
    on conflict (project_id, edition_id) do update set active = true
    returning id into link_id;
  return link_id;
end $$;
revoke all on function public.activate_project_deployment(uuid,uuid) from public, anon;
grant execute on function public.activate_project_deployment(uuid,uuid) to authenticated;

grant select, update(active,visibility,operator_id) on public.project_deployments to authenticated;
create policy project_link_read on public.project_deployments for select to authenticated
  using ((select public.project_operator_role()) = 'admin' or
    ((select public.project_operator_role()) = 'editor' and operator_id = (select auth.uid()) and active));
create policy project_link_manage on public.project_deployments for update to authenticated
  using ((select public.project_operator_role()) = 'admin')
  with check ((select public.project_operator_role()) = 'admin');

-- Reuse the existing project identity and published-project policy.
grant select, insert(slug,name,summary) on public.projects to authenticated;
create policy project_operator_read on public.projects for select to authenticated
  using ((select public.project_operator_role()) = 'admin' or exists (
    select 1 from public.project_deployments d where d.project_id = projects.id
  ));
create policy project_admin_create on public.projects for insert to authenticated
  with check ((select public.project_operator_role()) = 'admin' and not published
    and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 120
    and length(btrim(name)) between 1 and 200 and status = 'active' and content = '{}'::jsonb);

-- RLS on the link limits editors to the assigned edition. The public directory
-- view removes unverified occurrences even after an earlier successful activation.
grant select, insert(project_id,project_deployment_id,title,starts_at,ends_at,room,submission,audience,visibility),
  update(title,starts_at,ends_at,room,submission,audience,visibility) on public.sessions to authenticated;
create policy session_operator_access on public.sessions for all to authenticated
  using ((select public.project_operator_role()) = 'admin' or exists (
    select 1 from public.project_deployments d where d.id = sessions.project_deployment_id
  ))
  with check (
    (project_id is not null and (select public.project_operator_role()) = 'admin'
      and exists (select 1 from public.projects p where p.id = sessions.project_id and p.status = 'active'))
    or exists (
      select 1 from public.project_deployments d
      join public.public_convention_editions e on e.id = d.edition_id
      join public.projects p on p.id = d.project_id
      where d.id = sessions.project_deployment_id and d.active and p.status = 'active'
        and e.status = 'scheduled' and isfinite(e.start_at)
    )
  );

grant select, insert(session_id,court,referee_id,active), update(referee_id,active)
  on public.session_referees to authenticated;
create policy referee_admin on public.session_referees for all to authenticated
  using ((select public.project_operator_role()) = 'admin')
  with check ((select public.project_operator_role()) = 'admin');

-- PostgREST's generic upsert would also require UPDATE on both owner keys.
-- Name only mutable columns here, still using the caller's RLS and privileges.
create function public.assign_session_referee(p_session_id uuid, p_court text, p_referee_id uuid)
returns table(session_id uuid, court text) language sql security invoker set search_path = '' as $$
  insert into public.session_referees as r(session_id,court,referee_id)
    values (p_session_id,p_court,p_referee_id)
    on conflict on constraint session_referees_pkey do update
      set referee_id = excluded.referee_id, active = true
    returning r.session_id, r.court
$$;
revoke all on function public.assign_session_referee(uuid,text,uuid) from public, anon;
grant execute on function public.assign_session_referee(uuid,text,uuid) to authenticated;

-- Definer views deliberately expose only these columns. The eligibility join
-- is shared by public discovery and the signed-in referee's own assignments.
create view public.scheduled_project_sessions with (security_barrier = true) as
select s.id, p.id as project_id, d.id as project_deployment_id, d.edition_id,
       s.title, s.starts_at, s.ends_at, s.room,
       (p.published and (d.id is null or d.visibility = 'public')
         and s.visibility = 'public' and s.audience = 'all') as discoverable
from public.sessions s
left join public.project_deployments d on d.id = s.project_deployment_id
join public.projects p on p.id = coalesce(s.project_id,d.project_id)
left join public.convention_editions e on e.id = d.edition_id
where p.status = 'active' and s.submission = 'accepted' and s.starts_at is not null
  and (s.project_id is not null or (d.active and e.verification_status = 'official'
       and e.status = 'scheduled' and isfinite(e.start_at)));
revoke all on public.scheduled_project_sessions from public, anon, authenticated;

create view public.public_project_sessions with (security_barrier = true) as
select id, project_id, project_deployment_id, edition_id, title, starts_at, ends_at, room
from public.scheduled_project_sessions where discoverable;
create view public.my_referee_sessions with (security_barrier = true) as
select s.id, s.title, s.starts_at, s.ends_at, s.room, r.court
from public.scheduled_project_sessions s
join public.session_referees r on r.session_id = s.id
where r.active and r.referee_id = (select auth.uid())
  and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false';
revoke all on public.public_project_sessions, public.my_referee_sessions from public, anon, authenticated;
grant select on public.public_project_sessions to anon, authenticated;
grant select on public.my_referee_sessions to authenticated;
notify pgrst,'reload schema';
commit;
