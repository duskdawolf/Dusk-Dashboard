-- Read-only preflight for an isolated staging project after R1, R3, R4 and R5.1.
-- Run as its database administrator. Investigate every false result or error.
-- No row content, credentials or live configuration is returned or changed.
begin read only;
with required_table(name) as (
  values ('public.project_deployments'), ('public.sessions'), ('public.session_referees'),
         ('toss.tournaments'), ('toss.matches'), ('toss.entrants'), ('toss.courts'),
         ('toss.actions'), ('toss.reservations'), ('public.projects'), ('public.profiles')
), server_lock(name) as (
  values ('public.projects'), ('public.profiles'), ('public.convention_editions'),
         ('public.project_deployments'), ('public.sessions'), ('public.session_referees')
), required_rpc(name) as (
  values ('donk_list'), ('donk_snapshot'), ('donk_preview'), ('donk_manage'),
         ('donk_accept'), ('donk_directory'), ('donk_display'), ('donk_review')
), checks(label, ok) as (
  select 'RLS on ' || name, coalesce(c.relrowsecurity, false)
    from required_table left join pg_class c on c.oid=to_regclass(name)
  union all
  select 'service read and row lock on ' || name,
    has_table_privilege('service_role', name, 'select') and
    has_any_column_privilege('service_role', name, 'update') from server_lock
  union all
  select 'session insert and assignment rotation',
    has_table_privilege('service_role','public.sessions','insert') and
    has_column_privilege('service_role','public.session_referees','active','update')
  union all
  select 'server-only RPC ' || r.name,
    count(p.oid)=1 and bool_and(has_function_privilege('service_role',p.oid,'execute') and
        not has_function_privilege('anon',p.oid,'execute') and
        not has_function_privilege('authenticated',p.oid,'execute'))
    from required_rpc r left join pg_proc p on p.pronamespace='public'::regnamespace and p.proname=r.name
    group by r.name
  union all
  select 'no browser use of private schema',
    not has_schema_privilege('anon','toss','usage') and
    not has_schema_privilege('authenticated','toss','usage')
  union all
  select 'no private match tables in Supabase Realtime',
    not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='toss')
  union all
  select 'append-only service journal',
    has_table_privilege('service_role','toss.actions','insert') and
    not has_table_privilege('service_role','toss.actions','delete,update,truncate')
  union all
  select 'R3 reviewed unplayed draw replacement available',
    position('delete from toss.matches where session_id=sid' in prosrc)>0
    from pg_proc where oid='toss.initialize(uuid,jsonb)'::regprocedure
  union all
  select 'review decisions and attempt-scoped revisions enabled',
    to_regclass('toss.match_revision') is null and
    exists(select from pg_index where indexrelid='toss.attempt_revision'::regclass and indisvalid and indisunique)
    and not exists(select from pg_constraint where conrelid in ('toss.matches'::regclass,'toss.actions'::regclass)
      and conname in ('matches_method_check','actions_kind_check'))
    and (select count(*) from pg_constraint where conrelid in ('toss.matches'::regclass,'toss.actions'::regclass)
      and conname in ('match_methods','journal_kinds') and convalidated)=2
  union all
  select 'limited views and anonymous denials',
    has_table_privilege('anon','public.public_project_sessions','select') and
    has_table_privilege('anon','public.public_convention_editions','select') and
    has_table_privilege('authenticated','public.my_referee_sessions','select') and
    not has_table_privilege('anon','public.my_referee_sessions','select') and
    not has_table_privilege('anon','public.sessions','select,insert,update,delete') and
    not has_table_privilege('anon','public.project_deployments','select,insert,update,delete') and
    not has_table_privilege('anon','public.session_referees','select,insert,update,delete')
)
select label,coalesce(ok,false) as passed from checks order by label;
rollback;
