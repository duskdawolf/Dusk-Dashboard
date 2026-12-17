-- Apply after 20261218_project_sessions.sql. No data import or public table grants.
begin;
create schema toss;
revoke all on schema toss from public, anon, authenticated;
grant usage on schema toss to service_role;

-- Prevent a revoked and later reinstated device reusing its original lease.
alter table public.session_referees add column assignment_id uuid not null default gen_random_uuid();
create function toss.rotate_assignment() returns trigger language plpgsql set search_path='' as $$
begin
  new.assignment_id := gen_random_uuid();
  return new;
end $$;
create trigger rotate_assignment before update on public.session_referees
  for each row execute function toss.rotate_assignment();

create table toss.tournaments (
  session_id uuid primary key references public.sessions(id) on delete restrict,
  seq bigint not null default 0,
  preview jsonb,
  draw_id uuid unique,
  capacity int check (capacity between 2 and 128),
  seeding text check (seeding in ('manual','random')),
  rules jsonb,
  broadcast boolean not null default false,
  signed_by uuid references public.profiles(id),
  signed_at timestamptz,
  check ((signed_by is null) = (signed_at is null)),
  check ((draw_id is null and preview is not null and rules is null and not broadcast)
     or (draw_id is not null and capacity is not null and seeding is not null and rules is not null
       and (rules->>'sessionId')::uuid = session_id and rules->>'version' = '1.2'
       and length(rules->>'hash') = 64))
);
create table toss.entrants (
  session_id uuid not null references toss.tournaments,
  id uuid not null,
  alias text not null check (length(btrim(alias)) between 1 and 64),
  consent boolean not null,
  seed int not null check (seed between 1 and 128),
  primary key(session_id,id), unique(session_id,seed)
);
create unique index distinct_alias on toss.entrants(session_id, lower(btrim(alias)));
create table toss.courts (
  session_id uuid not null references toss.tournaments,
  court text not null check (court in ('1','2','3','4')),
  primary key(session_id,court)
);

-- Binary heap. Slot 1 is the final. Slots 2k and 2k+1 feed A and B of k.
-- This gives every winner exactly one destination and precludes cycles.
create table toss.matches (
  session_id uuid not null references toss.tournaments,
  id uuid not null default gen_random_uuid(),
  slot int not null check (slot between 1 and 127),
  a uuid, b uuid, court text,
  setup jsonb, state jsonb,
  revision int not null default 0,
  winner uuid, method text check (method in ('bye','forfeit','target','skunk','time','overtime','sitting','immaculate')),
  manual boolean not null default false,
  supervisor uuid references public.profiles(id),
  check (manual or supervisor is null),
  updated_at timestamptz not null default clock_timestamp(),
  primary key(session_id,id), unique(session_id,slot),
  foreign key(session_id,a) references toss.entrants,
  foreign key(session_id,b) references toss.entrants,
  foreign key(session_id,court) references toss.courts,
  check (a is null or b is null or a <> b),
  check ((winner is null) = (method is null)),
  check (winner is null or winner is not distinct from a or winner is not distinct from b),
  check (court is null or (a is not null and b is not null)),
  check ((setup is null) = (state is null)),
  check ((setup is null and revision = 0) or (setup is not null and court is not null
    and setup->>'matchId' = id::text and setup->>'sessionId' = session_id::text
    and setup->>'court' = court and revision = (state->>'revision')::int))
);
create unique index occupied_court on toss.matches(session_id,court) where winner is null or manual;
-- A reservation counts as active. Unique across both sides of every court.
create table toss.reservations (
  session_id uuid not null, entrant_id uuid not null, match_id uuid not null,
  primary key(session_id,entrant_id),
  foreign key(session_id,entrant_id) references toss.entrants,
  foreign key(session_id,match_id) references toss.matches
);
create function toss.reserve() returns trigger language plpgsql set search_path='' as $$
begin
  delete from toss.reservations where session_id=new.session_id and match_id=new.id;
  if new.court is not null and (new.winner is null or new.manual) then
    insert into toss.reservations values (new.session_id,new.a,new.id),(new.session_id,new.b,new.id);
  end if;
  return new;
end $$;
create trigger reserve_players after insert or update of a,b,winner,court,manual on toss.matches
  for each row execute function toss.reserve();

-- One immutable journal. No separate projector / spectator log.
create table toss.actions (
  session_id uuid not null, match_id uuid not null, seq bigint not null,
  actor uuid not null references public.profiles(id),
  kind text not null check (kind in ('start','score','forfeit','freeze','reconcile','restore')),
  receipt jsonb not null, recorded_at timestamptz not null default clock_timestamp(),
  primary key(session_id,seq), foreign key(session_id,match_id) references toss.matches
);
create unique index match_request on toss.actions(session_id,match_id,(receipt#>>'{request,id}')) where kind='score';
create unique index match_revision on toss.actions(session_id,match_id,((receipt#>>'{state,revision}')::int)) where kind='score';
create index match_playback on toss.actions(session_id,match_id,seq);

alter table toss.tournaments enable row level security;
alter table toss.entrants enable row level security;
alter table toss.courts enable row level security;
alter table toss.matches enable row level security;
alter table toss.actions enable row level security;
alter table toss.reservations enable row level security;
revoke all on all tables in schema toss from public, anon, authenticated, service_role;
grant select,insert on all tables in schema toss to service_role;
grant update on toss.tournaments,toss.matches to service_role;
grant delete on toss.reservations,toss.matches,toss.entrants,toss.courts to service_role;

-- Only server credentials can supply the verified Auth actor. R1 caller-scoped
-- queries gate the service call. Recheck the actual profile/link under lock.
create function toss.authorize_link(link uuid, actor uuid) returns void
language plpgsql security invoker set search_path='' as $$
begin
  perform 1 from public.project_deployments d
    join public.projects p on p.id=d.project_id
    join public.convention_editions e on e.id=d.edition_id
    join public.profiles u on u.id=actor
    where d.id=link and d.active and p.status='active' and p.slug='donk-toss'
      and e.verification_status='official' and e.verified_at is not null and e.status='scheduled'
      and (u.role='admin' or (u.role='editor' and d.operator_id=actor))
    for share of d,p,e,u;
  if not found then raise insufficient_privilege; end if;
end $$;

-- Comparisons use the session sequence for administrative changes and match
-- revisions for scoring. Courts never invalidate each other's scoring inputs.
create function public.donk_preview(p_actor uuid,p_session uuid,p_link uuid,p_seq bigint,p_draw jsonb)
returns bigint language plpgsql security invoker set search_path='' as $$
declare t toss.tournaments; details jsonb := p_draw->'schedule';
begin
  perform toss.authorize_link(p_link,p_actor);
  insert into public.sessions(id,project_deployment_id,title)
    values(p_session,p_link,details->>'title') on conflict(id) do nothing;
  perform 1 from public.sessions where id=p_session and project_deployment_id=p_link for update;
  if not found then raise insufficient_privilege; end if;
  select * into t from toss.tournaments where session_id=p_session for update;
  if not found then
    if p_seq<>0 or not exists(select from public.sessions where id=p_session and submission='draft' and visibility='private')
      then raise exception 'Select a private draft'; end if;
    insert into toss.tournaments(session_id,preview) values(p_session,p_draw);
  elsif t.preview=p_draw then return t.seq;
  elsif t.seq<>p_seq or t.signed_at is not null or (t.draw_id is not null and
    (not coalesce((p_draw->>'replace')::boolean,false) or t.draw_id=(p_draw->>'token')::uuid
     or exists(select from toss.actions where session_id=p_session))) then
    raise exception 'Stale or started tournament';
  end if;
  if t.draw_id is null then
    update public.sessions set title=details->>'title' where id=p_session;
  end if;
  update toss.tournaments set seq=seq+1,preview=p_draw where session_id=p_session returning seq into t.seq;
  return t.seq;
end $$;

create function toss.initialize(sid uuid, draw jsonb) returns void
language plpgsql security invoker set search_path='' as $$
declare
  details jsonb := draw->'schedule';
  total int := jsonb_array_length(draw->'players');
  width int := 2;
  games jsonb := draw->'games';
begin
  if total<2 or total>(draw->>'capacity')::int or (draw->>'courts')::int not between 1 and 4
      or exists(select from toss.actions where session_id=sid) then raise exception 'Invalid draw'; end if;
  while width<total loop width:=width*2; end loop;
  if jsonb_array_length(games)<>width/2 then raise exception 'Invalid field'; end if;
  -- Only a separately reviewed pre-play replacement can reach these deletes.
  delete from toss.reservations where session_id=sid;
  delete from toss.matches where session_id=sid;
  delete from toss.entrants where session_id=sid;
  delete from toss.courts where session_id=sid;
  update public.sessions set title=details->>'title',room=details->>'room',
    starts_at=(details->>'starts_at')::timestamptz, ends_at=(details->>'ends_at')::timestamptz,
    submission='accepted',audience=details->>'audience',visibility='private' where id=sid;
  update toss.tournaments set preview=null, draw_id=(draw->>'token')::uuid,
    rules=draw->'rules',capacity=(draw->>'capacity')::int,seeding=draw->>'seeding',broadcast=false
    where session_id=sid;
  insert into toss.courts select sid,i::text from generate_series(1,(draw->>'courts')::int) i;
  insert into toss.entrants
    select sid,(p->>'id')::uuid,p->>'alias',(p->>'consent')::boolean,i
    from jsonb_array_elements(draw->'players') with ordinality as roster(p,i);
  insert into toss.matches(session_id,slot,a,b,method,winner)
    select sid,width/2+i-1,(g->>'a')::uuid,(g->>'b')::uuid,
      case when g->>'b' is null then 'bye' end,
      case when g->>'b' is null then (g->>'a')::uuid end
    from jsonb_array_elements(games) with ordinality as pairs(g,i);
  if (select count(distinct x) from toss.matches m cross join lateral unnest(array[m.a,m.b]) x
      where m.session_id=sid)<>total or
     (select sum(num_nonnulls(a,b)) from toss.matches where session_id=sid)<>total or
     exists(select from toss.matches where session_id=sid and a is null)
    then raise exception 'Each seed must appear once'; end if;
  insert into toss.matches(session_id,slot,a,b)
    select sid,i,l.winner,r.winner from generate_series(1,width/2-1) i
      left join toss.matches l on l.session_id=sid and l.slot=2*i
      left join toss.matches r on r.session_id=sid and r.slot=2*i+1;
end $$;

create function toss.advance(sid uuid, child int, advancing uuid) returns void
language plpgsql security invoker set search_path='' as $$
begin
  if child=1 then return; end if;
  update toss.matches set
    a=case when child%2=0 then advancing else a end,
    b=case when child%2=1 then advancing else b end,
    court=null,updated_at=clock_timestamp()
    where session_id=sid and slot=child/2 and setup is null and winner is null;
  if not found then raise exception 'Downstream result locked for review'; end if;
end $$;

create function public.donk_manage(p_actor uuid,p_session uuid,p_seq bigint,p_command jsonb)
returns bigint language plpgsql security invoker set search_path='' as $$
declare
  t toss.tournaments; m toss.matches; item jsonb; winner_id uuid;
  op text := p_command->>'kind';
  init jsonb := p_command->'initial';
begin
  perform toss.authorize_link((select project_deployment_id from public.sessions where id=p_session),p_actor);
  perform 1 from public.sessions where id=p_session for update;
  select * into strict t from toss.tournaments where session_id=p_session for update;
  if op='initialize' and t.draw_id=(p_command->>'token')::uuid then return t.seq; end if;
  if t.seq<>p_seq then raise exception 'Refresh tournament'; end if;
  if op='broadcast' and t.draw_id is not null then
    update toss.tournaments set broadcast=(p_command->>'enabled')::boolean where session_id=p_session;
  elsif t.signed_at is not null then raise exception 'Result signed';
  elsif op='initialize' and t.preview is not null and t.preview->>'token'=p_command->>'token' then
    perform toss.initialize(p_session,t.preview);
  elsif op='discard' and t.draw_id is not null then
    update toss.tournaments set preview=null where session_id=p_session;
  elsif t.preview is not null or t.draw_id is null then raise exception 'Review the draw';
  elsif op='sign' then
    if exists(select from toss.matches where session_id=p_session and (winner is null or manual))
      then raise exception 'Incomplete bracket'; end if;
    update toss.tournaments set signed_by=p_actor,signed_at=clock_timestamp(),broadcast=false where session_id=p_session;
  elsif op='assign' then
    for item in select value from jsonb_array_elements(p_command->'assignments') loop
      update toss.matches set court=item->>'court',updated_at=clock_timestamp()
        where session_id=p_session and id=(item->>'matchId')::uuid and a is not null and b is not null
          and winner is null and setup is null;
      if not found then raise exception 'Match unavailable'; end if;
    end loop;
  else
    select * into strict m from toss.matches where session_id=p_session and id=(p_command->>'matchId')::uuid for update;
    if op in ('start','forfeit') and exists(select from toss.matches
      where session_id=p_session and slot/2=m.slot and manual) then raise exception 'Resolve held court first'; end if;
    if op='start' and m.court is not null and m.setup is null and m.winner is null
        and init#>'{setup,rules}'=t.rules and init#>>'{setup,stage}'=(case when m.slot=1 then 'final' else 'preliminary' end)
        and exists(select from public.sessions where id=p_session and submission='accepted' and starts_at is not null)
        and exists(select from public.session_referees where session_id=p_session and court=m.court and active for share) then
      update toss.matches set setup=init->'setup',state=init->'state',updated_at=clock_timestamp()
        where session_id=p_session and id=m.id;
    elsif op='forfeit' and m.a is not null and m.b is not null and m.winner is null and not m.manual then
      winner_id := (p_command->>'winner')::uuid;
      update toss.matches set winner=winner_id,method='forfeit',updated_at=clock_timestamp()
        where session_id=p_session and id=m.id;
      perform toss.advance(p_session,m.slot,winner_id);
    elsif op='reconcile' and m.manual and m.supervisor is null then
      update toss.matches set supervisor=p_actor,updated_at=clock_timestamp()
        where session_id=p_session and id=m.id;
    elsif op in ('freeze','restore') and m.setup is not null and m.manual=(op='restore')
        and (m.winner is null or m.manual) then
      update toss.matches set manual=(op='freeze'),supervisor=null,updated_at=clock_timestamp()
        where session_id=p_session and id=m.id;
      -- Rotate the assignment epoch so a device cannot post a queued pre-hold command on restore.
      update public.session_referees set active=active where session_id=p_session and court=m.court;
    else raise exception 'Invalid match operation'; end if;
    insert into toss.actions(session_id,match_id,seq,actor,kind,receipt)
      values(p_session,m.id,t.seq+1,p_actor,op,p_command-'initial');
  end if;
  update toss.tournaments set seq=seq+1 where session_id=p_session;
  return t.seq+1;
end $$;

-- A reducer candidate is computed only on the server. The transaction rechecks
-- its inputs including the lease under a row lock, before any effect is visible.
create function public.donk_accept(p_actor uuid,p_session uuid,p_assignment uuid,p_receipt jsonb,p_paper text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  req jsonb := p_receipt->'request'; ev jsonb := p_receipt->'evidence';
  next_state jsonb := p_receipt->'state'; outcome jsonb := next_state#>'{position,result}';
  t toss.tournaments; m toss.matches; prior toss.actions; advancing uuid;
begin
  perform 1 from public.sessions s
    join public.project_deployments d on d.id=s.project_deployment_id
    join public.projects p on p.id=d.project_id
    join public.convention_editions e on e.id=d.edition_id
    where s.id=p_session and s.submission='accepted' and s.starts_at is not null
      and d.active and p.status='active' and p.slug='donk-toss' and e.verification_status='official'
      and e.status='scheduled' and e.verified_at is not null for share of s,d,p,e;
  if not found then raise insufficient_privilege; end if;
  select * into strict t from toss.tournaments where session_id=p_session for update;
  select * into strict m from toss.matches where session_id=p_session and id=(req->>'matchId')::uuid for update;
  perform 1 from public.session_referees r
    where r.session_id=p_session and r.court=m.court and r.referee_id=p_actor
      and r.assignment_id=p_assignment and r.active for share;
  if not found or req->>'sessionId' is distinct from p_session::text or req->>'court' is distinct from m.court
     or req->>'refereeId' is distinct from p_actor::text or ev->>'actorId' is distinct from p_actor::text
     or ev->>'assignedRefereeId' is distinct from p_actor::text then raise insufficient_privilege; end if;
  select * into prior from toss.actions where session_id=p_session and match_id=m.id
    and kind='score' and receipt#>>'{request,id}'=req->>'id';
  if found then
    if prior.receipt->'request' is distinct from req or prior.receipt->>'paper' is distinct from p_paper
      then raise exception 'Conflicting action ID'; end if;
    return jsonb_build_object('seq',prior.seq,'duplicate',true,'receipt',prior.receipt);
  end if;
  if m.setup is null or m.method='forfeit' or t.signed_at is not null or m.manual<>(p_paper is not null)
    or (m.manual and (m.supervisor is null or m.supervisor=p_actor or length(btrim(p_paper))=0))
    or (req->>'expectedRevision')::int is distinct from m.revision
    or (next_state->>'revision')::int is distinct from m.revision+1
    or req->>'rulesVersion' is distinct from t.rules->>'version' or req->>'rulesHash' is distinct from t.rules->>'hash'
    or (m.winner is not null and req#>>'{command,kind}' is distinct from 'undo')
    or (ev->>'atMs')::bigint < (m.state#>>'{clock,asOfMs}')::bigint
    then raise exception 'Stale, locked or invalid match'; end if;
  if m.winner is not null then
    perform toss.advance(p_session,m.slot,null);
  end if;
  advancing := case outcome->>'winner' when 'A' then m.a when 'B' then m.b end;
  update toss.matches set state=next_state,revision=m.revision+1,winner=advancing,
    method=outcome->>'method',updated_at=clock_timestamp()
    where session_id=p_session and id=m.id;
  if advancing is not null then perform toss.advance(p_session,m.slot,advancing); end if;
  if p_paper is not null then p_receipt := p_receipt || jsonb_build_object('paper',p_paper); end if;
  insert into toss.actions(session_id,match_id,seq,actor,kind,receipt)
    values(p_session,m.id,t.seq+1,p_actor,'score',p_receipt);
  update toss.tournaments set seq=seq+1 where session_id=p_session;
  return jsonb_build_object('seq',t.seq+1,'duplicate',false,'receipt',p_receipt);
end $$;

-- One statement snapshot for bracket, action order and score. This function
-- returns internal data exclusively to the server, never directly to browsers.
create function public.donk_snapshot(p_session uuid,p_actor uuid,p_mode text,p_court text)
returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'session',to_jsonb(s),'editionName',e.name,'editionId',d.edition_id,'projectId',d.project_id,
    'tournament',to_jsonb(t),'nowMs',floor(extract(epoch from statement_timestamp())*1000),
    'courts',coalesce((select jsonb_agg(jsonb_build_object('court',c.court,'referee',r.referee_id,
       'assignment',r.assignment_id) order by c.court)
       from toss.courts c left join public.session_referees r
       on r.session_id=c.session_id and r.court=c.court and r.active where c.session_id=s.id),'[]'),
    'players',coalesce((select jsonb_agg(to_jsonb(x) order by x.seed) from toss.entrants x where x.session_id=s.id),'[]'),
    'matches',coalesce((select jsonb_agg(to_jsonb(m) order by m.slot) from toss.matches m where m.session_id=s.id),'[]'),
    'actions',coalesce((select jsonb_agg(to_jsonb(a) order by a.seq) from toss.actions a where a.session_id=s.id
       and (p_mode<>'referee' or exists(select from toss.matches x where x.session_id=s.id
         and x.id=a.match_id and x.court=p_court))),'[]'))
  from public.sessions s join public.project_deployments d on d.id=s.project_deployment_id
  join public.projects p on p.id=d.project_id join public.convention_editions e on e.id=d.edition_id
  left join toss.tournaments t on t.session_id=s.id
  where s.id=p_session and p.slug='donk-toss' and d.active and p.status='active'
    and e.status='scheduled' and e.verification_status='official' and e.verified_at is not null and (
    (p_mode='operator' and exists(select from public.profiles u where u.id=p_actor
      and (u.role='admin' or (u.role='editor' and d.operator_id=p_actor))))
    or (p_mode='referee' and s.submission='accepted' and s.starts_at is not null
      and exists(select from public.session_referees r join toss.courts c using(session_id,court)
        where r.session_id=s.id and r.referee_id=p_actor and r.court=p_court and r.active))
    or (p_mode='public' and t.broadcast and t.draw_id is not null and p.published
      and d.visibility='public' and s.visibility='public' and s.audience='all' and s.submission='accepted'
      and s.starts_at is not null and isfinite(e.start_at)))
$$;
create function public.donk_list(p_link uuid,p_actor uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
begin
  perform toss.authorize_link(p_link,p_actor);
  return coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'submission',s.submission,
    'status',case when t.signed_at is not null then 'signed' when t.preview is not null then 'review'
      when t.draw_id is null then s.submission
      when exists(select from toss.matches m where m.session_id=s.id and slot=1 and winner is not null) then 'complete'
      when exists(select from toss.actions a where a.session_id=s.id) then 'live' else 'ready' end)
    order by s.starts_at,s.id) from public.sessions s left join toss.tournaments t on t.session_id=s.id
    where s.project_deployment_id=p_link),'[]');
end $$;

revoke all on all functions in schema toss from public, anon, authenticated;
grant execute on all functions in schema toss to service_role;
revoke all on function public.donk_preview,public.donk_manage,public.donk_accept,public.donk_snapshot,public.donk_list
  from public,anon,authenticated;
grant execute on function public.donk_preview,public.donk_manage,public.donk_accept,public.donk_snapshot,public.donk_list
  to service_role;
notify pgrst,'reload schema';
commit;
