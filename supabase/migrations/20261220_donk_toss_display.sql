-- R4 after R3. The physical output is independent of public publication.
begin;
alter table toss.tournaments
  add column venue_mode text not null default 'off'
    check (venue_mode in ('off','auto','standby','bracket','championship')),
  add column hold_seconds int not null default 6 check (hold_seconds between 3 and 20);

create function toss.reset_display() returns trigger language plpgsql set search_path='' as $$
begin
  if new.draw_id is distinct from old.draw_id then new.venue_mode := 'off'; end if;
  return new;
end $$;
revoke all on function toss.reset_display() from public,anon,authenticated;
create trigger reset_display before update of draw_id on toss.tournaments
 for each row execute function toss.reset_display();

create function public.donk_display(p_session uuid,p_actor uuid,p_seq bigint,p_mode text,p_hold int)
returns bigint language plpgsql security invoker set search_path='' as $$
declare t toss.tournaments;
begin
  perform toss.authorize_link((select project_deployment_id from public.sessions where id=p_session),p_actor);
  perform 1 from public.sessions where id=p_session and (p_mode='off' or
    (submission='accepted' and audience in ('restricted','all') and starts_at is not null)) for share;
  if not found then raise insufficient_privilege; end if;
  select * into strict t from toss.tournaments where session_id=p_session for update;
  if p_mode<>'off' and (t.seq<>p_seq or t.draw_id is null) then
    raise exception 'Refresh tournament';
  end if;
  if p_mode in ('standby','bracket','championship') and exists (
      select from toss.matches where session_id=p_session and setup is not null and (winner is null or manual)
        and (p_mode<>'championship' or slot<>1)) then
    raise exception 'An active match would be hidden';
  end if;
  if p_mode='championship' and not exists (
      select from toss.matches where session_id=p_session and slot=1 and setup is not null)
    then raise exception 'Start the final first'; end if;
  update toss.tournaments set venue_mode=p_mode,hold_seconds=p_hold,seq=seq+1 where session_id=p_session;
  return t.seq+1;
end $$;

-- Archive discovery reuses R1 ancestor eligibility. Results require the
-- additional R3 broadcast approval. Never return assignments or raw receipts.
grant select on public.public_project_sessions to service_role;
create function public.donk_directory() returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',s.id,'linkId',s.project_deployment_id,'editionId',s.edition_id,'edition',e.name,
    'editionStart',e.start_at,'title',s.title,'start',s.starts_at,'end',s.ends_at,'room',s.room,
    'status',case when f.winner is not null then 'completed'
      when exists(select from toss.actions a where a.session_id=s.id) then 'live' else 'upcoming' end,
    'signed',t.signed_at is not null)
    order by e.start_at desc,s.starts_at,s.id),'[]')
  from public.public_project_sessions s join public.projects p on p.id=s.project_id
    join public.convention_editions e on e.id=s.edition_id
    join toss.tournaments t on t.session_id=s.id
    join toss.matches f on f.session_id=s.id and f.slot=1
  where p.slug='donk-toss' and e.verified_at is not null and t.broadcast and t.draw_id is not null
$$;
revoke all on function public.donk_directory,public.donk_display from public,anon,authenticated;
grant execute on function public.donk_directory,public.donk_display to service_role;
notify pgrst,'reload schema';
commit;
