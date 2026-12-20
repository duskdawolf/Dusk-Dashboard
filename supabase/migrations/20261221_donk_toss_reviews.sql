-- R5.1 after R4. Preserve every original attempt in the immutable journal.
begin;
alter table toss.matches
  add column attempt integer not null default 0 check (attempt >= 0),
  add column review_count integer not null default 0 check (review_count >= 0),
  add column review jsonb,
  add constraint review_hold check (review is null or review_count > 0);
alter table toss.actions add column attempt integer not null default 0 check (attempt >= 0);
-- Validate replacement checks/index before retiring their narrower predecessors.
alter table toss.matches add constraint match_methods check
  (method in ('bye','forfeit','target','skunk','time','overtime','sitting','immaculate','ruling'));
alter table toss.matches drop constraint matches_method_check;
alter table toss.actions add constraint journal_kinds check
  (kind in ('start','score','forfeit','freeze','reconcile','restore','review','uphold','correct','replay'));
alter table toss.actions drop constraint actions_kind_check;
create unique index attempt_revision on toss.actions(session_id,match_id,attempt,
   ((receipt#>>'{state,revision}')::int)) where kind='score';
drop index toss.match_revision;
-- Keep match_request unique across all attempts.
create function toss.stamp_attempt() returns trigger language plpgsql set search_path='' as $$
begin
  select attempt into strict new.attempt from toss.matches
    where session_id=new.session_id and id=new.match_id;
  return new;
end $$;
create trigger stamp_attempt before insert on toss.actions for each row execute function toss.stamp_attempt();

-- Guard both legacy transaction entry points. Unaffected feeders may finish
-- into an empty side of a waiting slot. Nobody may start it during review.
create function toss.enforce_review() returns trigger language plpgsql set search_path='' as $$
begin
  -- An old court might have been occupied during resolution. Rotate again
  -- when the new attempt actually starts, even if the referee is unchanged.
  if old.setup is null and new.setup is not null and new.attempt>0 then
    update public.session_referees set active=active where session_id=new.session_id and court=new.court;
  end if;
  if old.review_count>0 and new.review_count=old.review_count and
     (old.setup is not null or old.winner is not null or new.setup is not null or
      new.winner is not null or new.court is not null or new.manual or
      (old.a is not distinct from new.a and old.b is not distinct from new.b)) then
    raise exception 'Resolve the review first';
  end if;
  if old.method='ruling' and new.attempt=old.attempt and old.review_count=new.review_count then
    raise exception 'Supervisor ruling locked';
  end if;
  return new;
end $$;
create trigger enforce_review before update on toss.matches for each row execute function toss.enforce_review();

create function toss.block_review_signing() returns trigger language plpgsql set search_path='' as $$
begin
  if new.signed_at is not null and exists(select from toss.matches
    where session_id=new.session_id and review_count>0) then raise exception 'Review outstanding'; end if;
  return new;
end $$;
create trigger block_review_signing before update of signed_at on toss.tournaments
 for each row execute function toss.block_review_signing();

-- Follow donk_manage lock order. Bind confirmation to the current sequence,
-- exact reviewed path and unique review ID, including after reconnect.
create function public.donk_review(p_actor uuid,p_session uuid,p_seq bigint,p_command jsonb)
returns bigint language plpgsql security invoker set search_path='' as $$
declare
  t toss.tournaments; root toss.matches; m toss.matches; path int[] := '{}';
  n int; op text := p_command->>'kind'; rationale text := btrim(p_command->>'reason');
  original jsonb; pause_entry jsonb; decision uuid; next_winner uuid; child int;
begin
  perform toss.authorize_link((select project_deployment_id from public.sessions where id=p_session),p_actor);
  perform 1 from public.sessions where id=p_session for update;
  select * into strict t from toss.tournaments where session_id=p_session for update;
  if t.seq<>p_seq or t.signed_at is not null or t.preview is not null or t.draw_id is null
     or op is null or op not in ('review','uphold','correct','replay')
     or coalesce(length(rationale),0) not between 1 and 500 or
     p_command->'confirmed' is distinct from 'true'::jsonb then raise exception 'Invalid or stale review'; end if;
  select * into strict root from toss.matches where session_id=p_session and id=(p_command->>'matchId')::uuid;
  if (op='review')<>(root.review is null) or root.a is null or root.b is null
    or (root.setup is null and root.winner is null) or root.method='bye'
    or (op<>'review' and (root.review->>'id') is distinct from (p_command->>'reviewId'))
    then raise exception 'Match not eligible for review'; end if;
  n:=root.slot;
  while n>0 loop path:=array_append(path,n); n:=n/2; end loop;
  if p_command->'slots' is distinct from to_jsonb(path) then raise exception 'Check affected matches'; end if;
  if op='correct' then
    decision:=(p_command->>'winner')::uuid;
    if root.winner is null or decision is null or decision not in (root.a,root.b) or decision=root.winner
      then raise exception 'Select the corrected advancing player'; end if;
  end if;
  select jsonb_agg(to_jsonb(g) order by slot desc) into original from toss.matches g
    where session_id=p_session and slot=any(path);
  foreach n in array path loop
    select * into strict m from toss.matches where session_id=p_session and slot=n for update;
    if m.manual or (op='review' and m.review_count>0 and
      (m.slot=root.slot or m.setup is not null or m.winner is not null or m.review is not null)) then
      raise exception 'Resolve overlapping review or paper hold'; end if;
    -- Rotate only the affected writer. Another match may have reused this court.
    if m.court is not null and (m.winner is null or not exists (
      select from toss.matches x where x.session_id=p_session and x.court=m.court and x.winner is null)) then
      update public.session_referees set active=active where session_id=p_session and court=m.court;
    end if;
    if op='review' then
      pause_entry:=null;
      if m.setup is not null and m.winner is null and not (m.state#>>'{clock,paused}')::boolean then
        pause_entry:=p_command->'pauses'->(m.id::text);
        if pause_entry#>>'{request,command,kind}' is distinct from 'pause' or
           pause_entry#>>'{request,matchId}' is distinct from m.id::text or
           pause_entry#>>'{evidence,actorId}' is distinct from p_actor::text or
           pause_entry#>'{state,position}' is distinct from m.state->'position' or
           pause_entry#>'{state,clock,paused}' is distinct from 'true'::jsonb or
           (pause_entry#>>'{state,revision}')::int is distinct from m.revision+1
           then raise exception 'Missing supervised pause'; end if;
        t.seq:=t.seq+1;
        insert into toss.actions(session_id,match_id,seq,actor,kind,receipt)
          values(p_session,m.id,t.seq,p_actor,'score',pause_entry);
      end if;
      update toss.matches set review_count=review_count+1,
        review=case when slot=root.slot then jsonb_build_object('id',gen_random_uuid(),
          'actor',p_actor,'reason',rationale,'opened',clock_timestamp()) else review end,
        state=coalesce(pause_entry->'state',state),revision=revision+(pause_entry is not null)::int
        where session_id=p_session and id=m.id;
    elsif op='uphold' then
      -- Resume remains an explicit logged referee action.
      update toss.matches set review_count=review_count-1,
        review=case when slot=root.slot then null else review end
        where session_id=p_session and id=m.id;
    else
      -- Preserve prior games in the receipt. Never invent a score for a ruling.
      update toss.matches set review_count=review_count-1,review=null,
        a=case when child%2=0 then next_winner else a end,
        b=case when child%2=1 then next_winner else b end,
        winner=case when n=root.slot then decision end,
        method=case when n=root.slot and decision is not null then 'ruling' end,
        setup=null,state=null,revision=0,court=null,attempt=attempt+1,updated_at=clock_timestamp()
        where session_id=p_session and id=m.id;
      next_winner:=case when n=root.slot then decision end;
      child:=n;
    end if;
  end loop;
  t.seq:=t.seq+1;
  insert into toss.actions(session_id,match_id,seq,actor,kind,receipt)
    values(p_session,root.id,t.seq,p_actor,op,jsonb_build_object('reason',rationale,
     'reviewId',coalesce(root.review->>'id',(select review->>'id' from toss.matches where session_id=p_session and id=root.id)),
     'slots',path,'previous',original,'winner',decision));
  update toss.tournaments set seq=t.seq,
    venue_mode=case when op in ('correct','replay') and venue_mode='championship' then 'auto' else venue_mode end
    where session_id=p_session;
  return t.seq;
end $$;
revoke all on function toss.stamp_attempt(),toss.enforce_review(),toss.block_review_signing(),
 public.donk_review(uuid,uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.donk_review(uuid,uuid,bigint,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
