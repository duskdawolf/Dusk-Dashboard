-- Only inside the disposable integration database, after deployment-ops.sql.
alter table events add column if not exists latitude float, add column if not exists longitude float, add column appearance_mode text;
grant select(id,title,start_at,end_at,location,state_code,latitude,longitude,description,tag,event_type,quarter) on events to anon;
alter table case_studies add column published_at timestamptz;
grant select on case_studies to anon;
alter table media add column event_id uuid, add column title text, add column caption text, add column alt_text text, add column sort_order int, add column created_at timestamptz;
alter table event_media add column caption_override text;
create table posts(id uuid primary key,title text,event_id uuid,status text,master_caption text,scheduled_at timestamptz,approved_at timestamptz,created_at timestamptz);
create table post_platforms(id uuid primary key,post_id uuid references posts(id),platform text,status text,post_url text);
create table post_metrics(platform_id uuid references post_platforms(id),captured_at timestamptz,likes int,comments int,shares int,saves int,reach int,impressions int);
grant select on posts, post_platforms, post_metrics to service_role;
update events set published=true, slug='winter-harbor',description='Bring your paws!',location='Montréal' where title='Winter Harbor 1';
update convention_editions set timezone='America/Toronto',venue_name='Festival Hall',theme='Biscuit Break',
 registration_url='https://example.org/register',schedule_url='https://example.org/schedule',
 policies_url='https://example.org/policies',registration_info='{"field_name":"RAW_SENTINEL"}'
where edition_key='wh-1';
insert into convention_edition_sources(edition_id,field_name,url,authority)
 select id,'venue_name','https://example.org/venue','official' from convention_editions where edition_key='wh-1';
insert into hotel_stays(con_prep_id,hotel_name,confirmation_code)
 select p.id,'PRIVATE_LODGING','PRIVATE_CODE' from con_preps p join events e on p.event_id=e.id where e.slug='winter-harbor';
insert into deployment_sub_events(event_id,title,starts_at,room,attendance_status,show_in_find_dusk,feature_on_next_stop)
 select id,'Wolf parade','2098-01-02T18:00Z'::timestamptz,'Lobby','hosting',true,true from events where slug='winter-harbor'
 union all select id,'PRIVATE_NEVER_SHOW','2098-01-02T19:00Z'::timestamptz,'Room 202','going',false,false from events where slug='winter-harbor';
insert into projects(slug,name,published) values ('public-meet','Wolf club',true);
insert into project_deployments(project_id,edition_id,visibility)
 select p.id,e.id,'public' from projects p cross join convention_editions e where p.slug='public-meet' and e.edition_key='wh-1';
insert into sessions(project_deployment_id,title,submission,audience,visibility,starts_at,ends_at)
 select d.id,s.title,'accepted',s.audience,s.visibility,'2098-01-02T20:00Z','2098-01-02T21:00Z' from project_deployments d
 cross join (values ('Photo meet','all','public'),('PRIVATE_AFTER_DARK','restricted','public'),('PRIVATE_TEST','all','private')) s(title,audience,visibility);
notify pgrst,'reload schema';
insert into convention_edition_hotels(edition_id,source_key,name,role,booking_url,source_url,verified_at)
 select id,'hotel-1','Parade Inn','main','https://example.org/book','https://example.org/hotel',now() from convention_editions where edition_key='wh-1';
update events set slug='private-harbor', description='PRIVATE_PLAN' where title='Winter Harbor 2';
