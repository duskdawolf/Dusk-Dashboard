alter table prep_tasks add column sort_order int default 0,add column status text default 'todo',add column due_at timestamptz;
alter table packing_items add column sort_order int default 0,add column packed bool default false;
alter table events add column suiting_mode text,add column find_me_notes text;
alter table hotel_stays add column created_at timestamptz default now();
alter table cost_entries add column created_at timestamptz default now();
alter table con_preps add column readiness_score int default 0;
create table travel_segments(id uuid,con_prep_id uuid,created_at timestamptz);
create table con_registrations(id uuid,con_prep_id uuid,created_at timestamptz);
create table deployment_sub_events(id uuid,con_prep_id uuid,event_id uuid,title text,starts_at timestamptz,location text,room text,suiting_mode text,attendance_status text,show_in_find_dusk bool,feature_on_next_stop bool);
create table case_studies(id uuid,event_id uuid,status text,published bool,image_url text,created_at timestamptz default now());
create table notification_deliveries(id uuid,notification_id uuid references notifications(id));
grant select on all tables in schema public to service_role;
grant update on prep_tasks,packing_items to service_role;
insert into prep_tasks(con_prep_id,title) select id,'Charge referee phones' from con_preps where event_id='10000000-0000-4000-8000-000000000020';
insert into packing_items(con_prep_id,label) select id,'Spare paws' from con_preps where event_id='10000000-0000-4000-8000-000000000020';
update events set location='Boston, MA',end_at='2027-01-17T15:00Z' where title='Anthro New England';
notify pgrst,'reload schema';
alter table events add unique(slug),add column event_theme text,add column tag text,add column tags text[], add column quarter text,add column route_visible boolean;
alter table con_preps add unique(event_id);
alter table convention_catalog add column abbreviation text;
alter table prep_tasks add column required boolean, add column counts_toward_readiness boolean, add column source text, add column task_type text, add column duration_minutes integer, add column parent_task_id uuid, add column notes text;
alter table packing_items add column category text,add column required boolean,add column notes text,add column source text,add column quantity integer;
grant insert,update on events,con_preps,prep_tasks,packing_items to service_role;
insert into convention_series(name,slug) values('Winter Harbor','winter-harbor');
insert into convention_editions(series_id,edition_key,name,edition_year,start_at,end_at,location,verification_status,verified_at,website_url)
select id,'wh-'||n,'Winter Harbor '||n,2098,make_date(2098,n,2),make_date(2098,n,4),'Montréal','official',now(),'https://example.org'
from convention_series cross join generate_series(1,4) n where slug='winter-harbor';
insert into convention_editions(series_id,edition_key,name,edition_year)
select id,'pending','Winter Harbor',2099 from convention_series where slug='winter-harbor';
grant insert,update on convention_series_official_sources to service_role;

-- Existing budget fields exercised by the Overview shortcut.
alter table cost_entries add column event_id uuid references events(id),
  add column owner_user_id uuid, add column currency text, add column source text,
  add column cost_status text, add column category text, add column vendor text, add column description text;
grant insert on cost_entries to service_role;
