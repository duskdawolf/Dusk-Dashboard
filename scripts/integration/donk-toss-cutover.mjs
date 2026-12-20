// Rehearse the initial rollout and rollback only in an empty, isolated PostgreSQL 17.
// No credentials, network, deployment actions or production rows.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { start, stop, sql } from "./postgres.mjs";

const file = (path) => readFileSync(path, "utf8");
const steps = [
  "20261218_project_sessions",
  "20261219_donk_toss_tournaments",
  "20261220_donk_toss_display",
  "20261221_donk_toss_reviews",
];
const bodies = steps.map((name) => {
  const source = file("supabase/migrations/" + name + ".sql");
  // Strip only the outer transaction of each exact input, never a function body.
  const match = source.match(/^(?:--[^\n]*\n)*begin;\n([\s\S]*)\ncommit;\s*$/);
  assert(match, name);
  return match[1];
});
const checks = file("scripts/integration/donk-toss-staging-check.sql")
  .split("begin read only;")[1]
  .split("rollback;")[0].trim();
const guard = `do $verify$
begin
  if (select count(*) <> 32 or not bool_and(passed) from (
    ${checks.replace(/;$/, "")}
  ) results) then raise exception 'Release verification failed'; end if;
  if exists (select from toss.tournaments) or exists (select from public.sessions)
    or exists (select from public.project_deployments) then
    raise exception 'Unexpected records during installation';
  end if;
end $verify$;`;
const install = ["begin;", "set local lock_timeout = '3s';", ...bodies, guard].join("\n");

function verify(rows) {
  const results = rows.split("\n");
  assert.equal(results.length, 32);
  assert.deepEqual(results.filter((r) => !r.endsWith("|t")), []);
}

function state() {
  return sql(`
    select jsonb_agg(to_jsonb(p) order by id) from projects p;
    select jsonb_agg(to_jsonb(e) order by id) from events e;
    select jsonb_agg(to_jsonb(c) order by event_id) from con_preps c;
    select relacl from pg_class where oid='public.projects'::regclass;
    select attname, attacl from pg_attribute where attrelid='public.projects'::regclass order by attnum;
    select jsonb_agg(to_jsonb(p) order by policyname) from pg_policies p where tablename='projects';`);
}

await start();
try {
  sql(file("scripts/fixtures/alpha-v31-2-prerequisites.sql"));
  const schema = file("supabase/schema.sql");
  sql(schema.match(/create table if not exists public\.projects \([\s\S]*?\n\);/)[0]);
  sql(file("scripts/fixtures/project-sessions.sql"));
  for (const name of ["Users can read own profile", "Public can read published projects"])
    sql(schema.match(new RegExp('create policy "' + name + '"[^;]*;'))[0]);
  sql(file("supabase/ALPHA_V31_2_CONVENTION_DIRECTORY_RUN_THIS.sql"));
  sql(`alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
    grant all on projects,profiles to anon,authenticated,service_role;
    insert into projects(slug,name,published) values ('visible','Public',true), ('private','Private',false);`);
  const baseline = state();
  const oldReader = "set role anon; select slug from projects where published order by slug";
  assert.equal(sql(oldReader), "visible");

  verify(sql(install + "\n" + checks + "\nrollback;"));
  assert.equal(state(), baseline);
  assert.equal(sql("select to_regnamespace('toss') is null and to_regclass('public.sessions') is null"), "t");
  console.log("32/32 before rollback. Original project grants, policies, plans and schema restored.");

  assert.throws(() => sql(install + "\nselect 1/0; commit;"), /22012/);
  assert.equal(state(), baseline);
  assert.equal(sql("select to_regclass('public.project_deployments') is null"), "t");
  console.log("Injected end-of-transaction failure left no partial release.");

  verify(sql(install + "\n" + checks + "\ncommit;"));
  assert.equal(sql(oldReader), "visible");
  assert.equal(sql("set role anon; select slug from projects"), "visible");
  assert.equal(sql("select count(*) from toss.tournaments"), "0");
  assert.equal(sql("select count(*) from public_project_sessions"), "0");
  assert.equal(sql("select count(*) from public.project_deployments"), "0");
  assert.equal(sql("select count(*) from public.sessions"), "0");
  assert.equal(sql("set role service_role; select public.donk_directory()"), "[]");
  assert.equal(sql("select count(*) from projects"), "2");
  console.log("32/32 on commit. Previous reader works. No tournament, session, project or broadcast created.");

  // Rehearse withdrawing R1's two additions on the pre-existing table.
  // Keep every new table and all later history intact. Never restore a shared
  // database to an older point just to revert a web release.
  sql(`begin;
    drop policy project_admin_create on public.projects;
    drop policy project_operator_read on public.projects;
    revoke insert(slug,name,summary) on public.projects from authenticated;
    commit;`);
  assert.equal(state(), baseline);
  assert.equal(sql(oldReader), "visible");
  assert.equal(sql("select to_regclass('toss.actions') is not null"), "t");
  console.log("Post-commit project policy rollback matched baseline. Tournament journal retained.");
} finally {
  stop();
}
