import test, { before, after } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { start, stop, sql, race } from "./postgres.mjs";
import { EditionSchema, officialEvidenceAllowed } from "../../src/lib/convention-directory/model.ts";

const file = name => readFileSync(name, "utf8");
const user = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const identity = (n, anonymous = false) =>
  `set role authenticated; set request.jwt.claims='{"sub":"${user(n)}","is_anonymous":${anonymous}}';\n`;
const admin = identity(1);
const as = (n, statement) => sql(identity(n) + statement);
const denied = (statement, code = "42501") =>
  assert.throws(() => sql(statement), new RegExp(code + ":"));
const uuid = /^[\da-f-]{36}$/;
const source = "https://www.anthronewengland.com/";
// Date-only schedule from ANE's homepage. Midnight denotes a local calendar
// date, never an announced tournament time. The automated suite stays offline.
const facts = EditionSchema.parse({
  edition_key: "catalog:10000000-0000-4000-8000-000000000010",
  name: "Anthro New England 2027", edition_year: 2027, website_url: source,
  theme: "Sleepytime", location: "Boston, MA", timezone: "America/New_York",
  date_precision: "date_only", start_at: "2027-01-14T00:00:00-05:00", end_at: "2027-01-17T00:00:00-05:00",
  status: "scheduled", sources: ["start_at", "end_at", "theme", "location"].map(field_name => ({field_name,url:source})),
});
let edition, series, project, independent, link, second, firstSession, secondSession, snapshot;
const plans = () => sql(`select jsonb_agg(to_jsonb(e) order by e.id) from events e;
  select jsonb_agg(to_jsonb(p) order by p.id) from con_preps p;`);
const activate = (id = edition) => `select activate_project_deployment('${project}', '${id}');`;
const official = changes => sql(`select dusk_directory_apply('${series}',
  '${JSON.stringify({ ...facts, ...changes })}', '${source}',true)`);
const createProject = slug => as(1,`insert into projects(slug,name) values ('${slug}','${slug}') returning id`);

before(async () => {
  await start();
  sql(file("scripts/fixtures/alpha-v31-2-prerequisites.sql"));
  const base = file("supabase/schema.sql");
  // Use the actual project definition and read policies, skip unrelated upgrades.
  sql(base.match(/create table if not exists public\.projects \([\s\S]*?\n\);/)[0]);
  sql(file("scripts/fixtures/project-sessions.sql"));
  for (const name of ["Users can read own profile", "Public can read published projects"])
    sql(base.match(new RegExp('create policy "' + name + '"[^;]*;'))[0]);
  sql(file("supabase/ALPHA_V31_2_CONVENTION_DIRECTORY_RUN_THIS.sql"));
  sql(file("supabase/migrations/20261218_project_sessions.sql"));
  edition = sql("select convention_edition_id from events where title='Personal plan'");
  series = sql("select id from convention_series where slug='ane'");
  assert.match(edition, uuid);
  assert.match(series, uuid);
  snapshot = plans();
});
after(stop);

test("permanent project can stand alone, slugs are unique and project creation is restricted", () => {
  project = createProject("donk-toss");
  independent = createProject("standalone");
  assert.match(project, uuid);
  assert.equal(as(1, `select count(*) from project_deployments where project_id='${independent}'`), "0");
  denied(admin + "insert into projects(slug,name) values ('donk-toss','duplicate')", "23505");
  denied(identity(2) + "insert into projects(slug,name) values ('other','other')");
  assert.equal(as(4, "select count(*) from projects"), "0");
});

test("official review promotes the existing edition in place, preserving personal operations", () => {
  denied(admin + activate(), "23514");
  assert.ok(officialEvidenceAllowed(source, [], facts.website_url));
  sql(`update convention_series set official_url='${source}' where id='${series}'`);
  assert.equal(official({}), edition);
  assert.equal(official({}), edition);
  assert.equal(sql(`select string_agg(field_name,',' order by field_name) from convention_edition_sources where edition_id='${edition}' and authority='official' and url='${source}'`), "edition,end_at,location,start_at,theme");
  assert.equal(plans(), snapshot);
  assert.equal(sql("select count(*) from events where event_type='hosting' and convention_edition_id is null"), "1");
  denied(`update events set convention_edition_id='${edition}' where event_type='hosting'`, "23514");
});

test("two overlapping activation transactions return one project link and leave the one plan intact", async () => {
  denied(identity(2) + activate());
  denied(identity(1, true) + activate());
  denied("set role anon;" + activate());
  const results = await race(admin + activate());
  link = results[0];
  assert.match(link, uuid);
  assert.equal(results[1], link);
  assert.equal(as(1, "select count(*) from project_deployments where active and visibility='private'"), "1");
  denied(`insert into project_deployments(project_id,edition_id) values ('${project}','${edition}')`, "23505");
  assert.equal(plans(), snapshot);
});

test("same-year occurrences have distinct keys, even without personal participation", () => {
  const other = official({ edition_key: "second-occurrence", name: "Synthetic second occurrence", start_at: "2027-08-01T12:00Z", end_at: null });
  assert.notEqual(other, edition);
  second = as(1, activate(other));
  assert.notEqual(second, link);
  assert.equal(sql(`select count(*) from events where convention_edition_id='${other}'`), "0");
  denied(`insert into convention_editions(series_id,edition_key,name) values ('${series}','second-occurrence','duplicate')`, "23505");
  for (const patch of [{status:"cancelled"}, {status:"postponed"}, {start_at:null}]) {
    const id = official({ edition_key: "invalid-" + JSON.stringify(patch), ...patch });
    denied(admin + activate(id), "23514");
  }
});

test("session owners are exclusive, immutable and protected by foreign keys", () => {
  const orphan = "insert into sessions(title) values ('orphan')";
  denied(admin + orphan); // PostgREST caller is stopped by RLS before CHECK.
  denied(orphan, "23514"); // Owner bypasses RLS, never the constraint.
  denied(admin + `insert into sessions(title,project_id,project_deployment_id) values ('two','${project}','${link}')`, "23514");
  denied(`insert into sessions(title,project_deployment_id) values ('broken','${user(5)}')`, "23503");
  const standalone = as(1, `insert into sessions(title,project_id) values ('Workshop','${independent}') returning id`);
  assert.match(standalone, uuid);
  denied(admin + `update sessions set project_deployment_id='${link}' where id='${standalone}'`);
  denied(`delete from projects where id='${independent}'`, "23503");
  denied(`delete from convention_editions where id='${edition}'`, "23503");
  denied(admin + `update project_deployments set edition_id='${user(5)}' where id='${link}'`);
});

test("an editor can schedule only under the assigned project link, with two independent private sessions", () => {
  as(1, `update project_deployments set operator_id='${user(2)}' where id='${link}'`);
  const insert = (id, title) =>
    `insert into sessions(title,project_deployment_id) values ('${title}','${id}') returning id`;
  firstSession = as(2, insert(link, "Donk Toss Tournament"));
  secondSession = as(2, insert(link, "Donk After Dark"));
  assert.notEqual(firstSession, secondSession);
  assert.equal(as(2, "select count(*) from sessions where visibility='private' and starts_at is null"), "2");
  assert.equal(as(3, "select count(*) from sessions"), "0");
  assert.equal(as(3, "select count(*) from project_deployments"), "0");
  assert.equal(as(3, "update sessions set title='forbidden' returning id"), "");
  assert.equal(as(2, "update project_deployments set visibility='public' returning id"), "");
  denied(identity(2) + insert(second, "other edition"));
  denied(identity(3) + insert(link, "other operator"));
  denied(identity(2) + `insert into sessions(title,project_id) values ('other','${independent}')`);
  denied(identity(2) + `update sessions set project_deployment_id='${second}' where id='${firstSession}'`);
  denied(`delete from project_deployments where id='${link}'`, "23503");
  assert.equal(sql("set role anon; select count(*) from public_project_sessions"), "0");
  denied("set role anon; select * from sessions");
  denied("set role anon; select * from project_deployments");
  denied(identity(4) + "select * from scheduled_project_sessions");
});

test("edition and project entry points return the same IDs and observe one edit", () => {
  const from = predicate => as(2, `select d.id,s.id,s.room from project_deployments d
    join sessions s on s.project_deployment_id=d.id where ${predicate} order by s.title`);
  const read = () => from(`d.edition_id='${edition}'`);
  assert.equal(read(), from(`d.project_id='${project}'`));
  as(2, `update sessions set room='A' where id='${firstSession}'`);
  assert.equal(read(), from(`d.id='${link}'`));
  assert.equal(read(), `${link}|${secondSession}|\n${link}|${firstSession}|A`);
  denied(identity(2) + "update sessions set visibility='public'", "23514");
  denied(identity(2) + "update sessions set starts_at=now()", "23514");
  denied(identity(2) + "update sessions set starts_at=now(), ends_at=now()", "23514");
});

const assignment = (session, actor) => `insert into session_referees(session_id,court,referee_id)
  values ('${session}','A','${user(actor)}')`;
const assigned = n => as(n, "select id,court from my_referee_sessions order by id");
test("two referees on court A have disjoint access, including after revocation and reassignment", () => {
  denied(identity(4) + assignment(firstSession, 4));
  const assign = actor => `select * from assign_session_referee('${firstSession}', 'A', '${user(actor)}')`;
  denied(identity(2) + assign(4));
  assert.equal(as(1, assign(4)), firstSession + "|A");
  as(1, assignment(secondSession, 5));
  denied(admin + assignment(secondSession, 4), "23505");
  assert.equal(assigned(4), "");
  // Synthetic exercise times only. No assertion of a real slot or audience.
  as(2, `update sessions set submission='accepted',starts_at='2027-01-15T22:00Z',
    ends_at='2027-01-15T23:00Z' where project_deployment_id='${link}'`);
  assert.equal(assigned(4), firstSession + "|A");
  assert.equal(assigned(5), secondSession + "|A");
  assert.equal(as(4, "select count(*) from sessions"), "0");
  assert.equal(as(4, "select count(*) from session_referees"), "0");
  assert.equal(as(4, "update sessions set title='forbidden' returning id"), "");
  assert.equal(sql(identity(4,true) + "select count(*) from my_referee_sessions"), "0");
  denied("set role anon; select * from my_referee_sessions");
  as(1, `update session_referees set active=false where session_id='${firstSession}'`);
  assert.equal(assigned(4), "");
  assert.equal(assigned(5), secondSession + "|A");
  assert.equal(as(1, assign(3)), firstSession + "|A");
  assert.equal(as(1, `update session_referees set active=false where session_id='${firstSession}'
    and court='A' and referee_id='${user(4)}' returning session_id`), "");
  assert.equal(assigned(4), "");
  assert.equal(assigned(3), firstSession + "|A");
});

const discover = () => sql("set role anon; select id from public_project_sessions order by id");
test("public projection requires publication through every ancestor and an all-ages audience", () => {
  as(2, `update sessions set visibility='public', audience='all' where id='${firstSession}'`);
  as(2, `update sessions set visibility='public', audience='restricted' where id='${secondSession}'`);
  assert.equal(discover(), "");
  as(1, `update project_deployments set visibility='public' where id='${link}'`);
  assert.equal(discover(), "");
  sql(`update projects set published=true where id='${project}'`);
  assert.equal(discover(), firstSession);
  assert.equal(as(1, activate()), link);
  assert.equal(discover(), firstSession);
  as(2, `update sessions set visibility='unlisted' where id='${firstSession}'`);
  assert.equal(discover(), "");
  as(2, `update sessions set visibility='public' where id='${firstSession}'`);
  const row = JSON.parse(sql("set role anon; select to_jsonb(s) from public_project_sessions s"));
  assert.deepEqual(Object.keys(row).sort(), ["edition_id","ends_at","id","project_deployment_id","project_id","room","starts_at","title"]);
  assert.equal(row.project_id, project);
  assert.equal(row.edition_id, edition);
  assert.equal(row.project_deployment_id, link);
});

test("directory corrections propagate and a cancelled edition blocks publication and assignments", () => {
  official({ theme: "Corrected fixture theme" });
  assert.equal(as(2, `select e.theme from public_convention_editions e join project_deployments d on e.id=d.edition_id where d.id='${link}'`), "Corrected fixture theme");
  official({ status: "cancelled" });
  assert.equal(discover(), "");
  assert.equal(assigned(5), "");
  denied(admin + activate(), "23514");
  denied(identity(2) + `update sessions set room='new' where id='${secondSession}'`);
  official({});
});

test("deactivation hides the link and reactivation retains identity and both sessions privately", () => {
  as(1, `update project_deployments set active=false,visibility='private' where id='${link}'`);
  assert.equal(discover(), "");
  assert.equal(assigned(5), "");
  assert.equal(as(2, "select count(*) from sessions"), "0");
  assert.equal(as(1, activate()), link);
  assert.equal(discover(), "");
  assert.equal(as(2, `select count(*) from sessions where id in ('${firstSession}','${secondSession}')`), "2");
  assert.equal(plans(), snapshot);
});
