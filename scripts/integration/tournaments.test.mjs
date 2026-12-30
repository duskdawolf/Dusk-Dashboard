import test, { before, after } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { start, stop, sql, race } from "./postgres.mjs";
import "../contracts/offline.mjs";

process.env.DONK_TOSS_PUBLIC_ENABLED = "true";
const file = (name) => readFileSync(name, "utf8");
const user = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const admin = user(1);
const claims = (n) =>
  `set role authenticated; set request.jwt.claims='{"sub":"${user(n)}","is_anonymous":false}';\n`;
const literal = (value) =>
  value == null
    ? "null"
    : "'" + (typeof value === "object" ? JSON.stringify(value) : String(value)).replaceAll("'", "''") + "'";
const statement = (name, args) =>
  "set role service_role; select public." +
  name +
  "(" +
  Object.entries(args)
    .map(([k, v]) => k + " => " + literal(v))
    .join(",") +
  ");";
const call = (name, args) => JSON.parse(sql(statement(name, args)) || "null");
let edition, project, link, standalone, personal;
const personalState = () =>
  sql(
    "select jsonb_agg(to_jsonb(e) order by id) from events e; select jsonb_agg(to_jsonb(c) order by event_id) from con_preps c;",
  );

before(async () => {
  await start();
  sql(file("scripts/fixtures/alpha-v31-2-prerequisites.sql"));
  const base = file("supabase/schema.sql");
  sql(base.match(/create table if not exists public\.projects \([\s\S]*?\n\);/)[0]);
  sql(file("scripts/fixtures/project-sessions.sql"));
  for (const name of ["Users can read own profile", "Public can read published projects"])
    sql(base.match(new RegExp('create policy "' + name + '"[^;]*;'))[0]);
  sql(file("supabase/ALPHA_V31_2_CONVENTION_DIRECTORY_RUN_THIS.sql"));
  sql(file("supabase/migrations/20261218_project_sessions.sql"));
  // Minimal existing server privileges on prerequisite tables in this fixture.
  sql(
    "grant select,update on projects,convention_editions,profiles,project_deployments,session_referees,sessions to service_role; grant insert on sessions to service_role;",
  );
  sql(file("supabase/migrations/20261219_donk_toss_tournaments.sql"));
  sql(file("supabase/migrations/20261220_donk_toss_display.sql"));
  sql(file("supabase/migrations/20261221_donk_toss_reviews.sql"));
  sql(`insert into profiles values ('${user(6)}','viewer'),('${user(7)}','viewer'),('${user(8)}','viewer');
    update convention_editions set verification_status='official',verified_at=now(),website_url='https://example.invalid/test';`);
  personal = personalState();
  edition = sql("select id from convention_editions where name like 'Anthro%' limit 1");
  const other = sql("select id from convention_editions where name like 'Test%' limit 1");
  project = sql("insert into projects(slug,name) values('donk-toss','Furry Donk Toss') returning id");
  const activate = (id) => sql(claims(1) + `select activate_project_deployment('${project}','${id}');`);
  link = activate(edition);
  standalone = activate(other);
});
after(stop);

test("only the server can access tournament RPCs and the private schema", () => {
  for (const role of ["anon", "authenticated"]) {
    assert.equal(sql(`select has_schema_privilege('${role}','toss','usage')`), "f");
    assert.equal(
      sql(`select count(*) from pg_proc where proname like 'donk_%'
      and has_function_privilege('${role}',oid,'execute')`),
      "0",
    );
    assert.throws(() => sql(`set role ${role}; select public.donk_list('${link}','${admin}')`), /42501/);
  }
  assert.deepEqual(call("donk_list", { p_link: link, p_actor: admin }), []);
  assert.throws(() => call("donk_list", { p_link: link, p_actor: user(2) }), /42501/);
});

const { createDraw, prepareScore, prepareManagement, management, scoreInput, verifyResults } = await import(
  "@/lib/donk-toss/tournament"
);
const { pinSessionRules } = await import("@/lib/donk-toss/scoring");
const snapshot = (sid, mode = "operator", actor = admin, court = null) =>
  call("donk_snapshot", { p_session: sid, p_actor: actor, p_mode: mode, p_court: court });
const published = (sid) => snapshot(sid, "public", null);
const base = (id, count, options = {}) => ({
  kind: "preview",
  link,
  replace: false,
  courts: 4,
  capacity: 32,
  seeding: "manual",
  schedule: {
    title: "Test field",
    room: "Synthetic",
    starts_at: "2027-01-14T18:00:00Z",
    ends_at: "2027-01-14T19:00:00Z",
    audience: "all",
  },
  players: Array.from({ length: count }, (_, i) => ({
    alias: "Player " + (i + 1),
    consent: i !== 1,
    checkedIn: true,
    withdrawn: false,
  })),
  stages: pinSessionRules(id).stages,
  ...options,
});
const preview = (sid, command, seq = 0) => {
  const input = management.parse({ sessionId: sid, seq, command });
  const draw = createDraw(sid, input.command);
  call("donk_preview", { p_session: sid, p_actor: admin, p_link: command.link, p_seq: seq, p_draw: draw });
  return draw;
};
const manage = (s, command) =>
  call("donk_manage", {
    p_actor: admin,
    p_session: s.session.id,
    p_seq: s.tournament.seq,
    p_command: prepareManagement(
      s,
      management.parse({ sessionId: s.session.id, seq: s.tournament.seq, command }),
    ),
  });
const confirm = (s) => manage(s, { kind: "initialize", token: s.tournament.preview.token });
const initialize = (n, options) => {
  const sid = randomUUID();
  preview(sid, base(sid, n, options));
  confirm(snapshot(sid));
  return sid;
};
const grant = (sid, court, n) =>
  sql(claims(1) + `select assign_session_referee('${sid}','${court}','${user(n)}')`);
const match = (s, slot) => s.matches.find((g) => g.slot === slot);
const entrant = (s, seed) => s.players[seed - 1].id;
const assign = (s, slots) =>
  manage(s, {
    kind: "assign",
    assignments: slots.map((slot, i) => ({
      matchId: match(s, slot).id,
      court: String(i + 1),
    })),
  });
function beginMatch(sid, slot) {
  const s = snapshot(sid);
  manage(s, { kind: "start", matchId: match(s, slot).id, opener: "A" });
}
const toss = (kind) => ({ kind: "toss", observation: { kind }, confirmed: true });
function candidate(s, slot, command, id = randomUUID(), extra = {}) {
  const m = match(s, slot);
  const c = s.courts.find((c) => c.court === m.court);
  return prepareScore(
    s,
    c.referee,
    scoreInput.parse({
      sessionId: s.session.id,
      matchId: m.id,
      court: m.court,
      assignment: c.assignment,
      id,
      expectedRevision: m.revision,
      rulesHash: s.tournament.rules.hash,
      rulesVersion: "1.2",
      command,
      ...extra,
    }),
  );
}
const accept = (args) => call("donk_accept", args);
const play = (sid, slot, kind, id) =>
  accept(candidate(snapshot(sid), slot, typeof kind === "string" ? toss(kind) : kind, id));
let first, second, third, other;
test("preview persists one seeded bracket per child, duplicate confirmation is harmless", async () => {
  first = randomUUID();
  const command = base(first, 9);
  command.players.at(-1).withdrawn = true;
  const draw = preview(first, command);
  const draft = snapshot(first);
  assert.deepEqual(draft.tournament.preview, draw);
  assert.equal(draft.matches.length, 0);
  const initializeSql = statement("donk_manage", {
    p_actor: admin,
    p_session: first,
    p_seq: draft.tournament.seq,
    p_command: { kind: "initialize", token: draw.token },
  });
  const [one, two] = await race(initializeSql);
  assert.equal(one, two);
  assert.equal(Number(one), confirm(draft));
  const s = snapshot(first);
  assert.equal(s.players.length, 8);
  assert.equal(s.matches.length, 7);
  assert.equal(s.session.visibility, "private");
  assert.equal(s.tournament.broadcast, false);
  assert.equal(published(first), null);
  assert.equal(
    s.matches.every((m) => m.court === null && !m.setup),
    true,
  );
  assert.throws(() => preview(first, command, s.tournament.seq), /Stale or started/);
  second = initialize(5, { seeding: "random" });
  third = initialize(3, { courts: 1 });
  other = initialize(2, { link: standalone, courts: 1 });
  const ids = call("donk_list", { p_link: link, p_actor: admin }).map((x) => x.id);
  assert.deepEqual(ids.sort(), [first, second, third].sort());
  const b = snapshot(second);
  assert.equal(b.matches.filter((m) => m.method === "bye").length, 3);
  assert.deepEqual(
    b.matches
      .filter((m) => m.slot >= 4)
      .flatMap((m) => [m.a, m.b])
      .filter(Boolean)
      .sort(),
    b.players.map((p) => p.id).sort(),
  );
  assert.equal(
    b.players.some((p) => s.players.some((q) => q.id === p.id)),
    false,
  );
  assert.notEqual(snapshot(other).editionId, s.editionId);
  const saved = snapshot(third);
  assert.throws(
    () => preview(third, base(third, 4, { link: standalone, replace: true }), saved.tournament.seq),
    /42501/,
  );
  assert.throws(
    () =>
      call("donk_manage", {
        p_actor: user(5),
        p_session: third,
        p_seq: saved.tournament.seq,
        p_command: { kind: "broadcast", enabled: true },
      }),
    /42501/,
  );
  const replacement = preview(third, base(third, 4, { replace: true }), snapshot(third).tournament.seq);
  assert.equal(snapshot(third).players.length, 3);
  confirm(snapshot(third));
  assert.deepEqual(
    snapshot(third).players.map((p) => p.id),
    replacement.players.map((p) => p.id),
  );
  assert.equal(snapshot(second).tournament.draw_id, b.tournament.draw_id);
  assert.throws(
    () => sql(`update toss.matches set a='${entrant(b, 1)}' where id='${match(s, 4).id}'`),
    /23503/,
  );
});

test("four active courts isolate officials, leases, conflicting retries and simultaneous writes", async () => {
  const s = snapshot(first);
  assign(s, [4, 5, 6, 7]);
  for (let i = 1; i <= 4; i++) {
    grant(first, i, i + 3);
    beginMatch(first, i + 3);
  }
  assert.equal(snapshot(first, "referee", user(4), "2"), null);
  assert.equal(snapshot(first, "referee", user(8), "1"), null);
  assert.equal(snapshot(second, "referee", user(4), "1"), null);
  assert.ok(snapshot(first, "referee", user(4), "1"));
  const active = snapshot(first);
  const a = candidate(active, 4, toss("feet"), "shared");
  const b = candidate(active, 4, toss("snout"));
  assert.throws(() => accept({ ...a, p_actor: user(5) }), /42501/);
  assert.throws(() => accept({ ...a, p_session: second }));
  assert.throws(() => accept({ ...a, p_assignment: active.courts[1].assignment }), /42501/);
  const altered = structuredClone(a);
  altered.p_receipt.request.rulesVersion = "1.3";
  assert.throws(() => accept(altered), /Stale/);
  await assert.rejects(race(statement("donk_accept", a), statement("donk_accept", b)), /Stale/);
  const accepted = accept(a);
  assert.equal(accepted.duplicate, true);
  assert.deepEqual(accepted.receipt, a.p_receipt);
  assert.throws(() => accept(candidate(active, 4, toss("miss"), "shared")), /Conflicting/);
  for (let i = 5; i <= 7; i++) accept(candidate(active, i, toss("immaculate"), "shared"));
  const current = snapshot(first);
  assert.equal(current.actions.length, 8);
  assert.equal(current.matches.filter((m) => m.revision === 1).length, 4);
  const old = candidate(current, 4, toss("miss"));
  grant(first, 1, 8);
  assert.throws(() => accept(old), /42501/);
  grant(first, 1, 4);
  assert.throws(() => accept(old), /42501/);
  sql(claims(1) + `update session_referees set active=false where session_id='${first}' and court='1'`);
  assert.equal(snapshot(first, "referee", user(4), "1"), null);
  assert.throws(() => accept(old), /42501/);
  grant(first, 1, 8);
  assert.throws(() => preview(first, base(first, 4, { replace: true }), current.tournament.seq), /Stale/);
  assert.throws(
    () => sql(`update toss.matches set b='${match(current, 4).a}' where id='${match(current, 5).id}'`),
    /23505/,
  );
  assert.throws(
    () =>
      sql(`update toss.matches set court='1',setup=jsonb_set(setup,'{court}','"1"')
    where id='${match(current, 5).id}'`),
    /23505/,
  );
  verifyResults(snapshot(first));
});

const { publicProjection } = await import("@/lib/donk-toss/projection");
const live = (sid, window) => {
  const s = published(sid);
  return s && publicProjection(s, window);
};
function publish(sid) {
  sql(`update projects set published=true where id='${project}';
    update project_deployments set visibility='public' where id=(select project_deployment_id from sessions where id='${sid}');
    update sessions set visibility='public' where id='${sid}'`);
  manage(snapshot(sid), { kind: "broadcast", enabled: true });
}
const legs = (sid, slot, ...throws) => {
  for (const kind of throws) play(sid, slot, kind);
};
const control = (sid, slot, kind) => {
  const s = snapshot(sid);
  manage(s, { kind, matchId: match(s, slot).id, reason: "INTERNAL supervisor record" });
};
test("confirmed plays, review, reconnect and publication checks stay scoped to one draw", () => {
  publish(first);
  const original = live(first);
  assert.equal(original.matches.filter((m) => m.status === "live").length, 4);
  assert.equal(original.feed.items.filter((p) => p.kind === "start").length, 4);
  assert.equal(original.feed.items.find((p) => p.provisional).provisional, 2);
  assert.deepEqual(original.matches.find((m) => m.slot === 4).score, { A: 0, B: 0 });
  assert.equal(live(second), null);
  const privateMiss = { kind: "toss", observation: { kind: "miss", reason: "INTERNAL ruling" } };
  const settled = play(first, 4, privateMiss, "round-end");
  const correction = play(first, 4, { kind: "undo", targetId: "round-end", reason: "INTERNAL correction" });
  const delta = live(first, { after: original.seq });
  assert.deepEqual(
    delta.feed.items.map((e) => e.seq),
    [settled.seq, correction.seq],
  );
  assert.equal(delta.feed.items[1].corrects, settled.seq);
  assert.equal(delta.feed.items[1].kind, "correction");
  assert.deepEqual(delta.matches.find((m) => m.slot === 4).score, { A: 0, B: 0 });
  assert.deepEqual(live(first, { after: original.seq }).feed, delta.feed);
  assert.deepEqual(live(first, { after: correction.seq }).feed.items, []);
  assert.deepEqual(live(first, { before: settled.seq }).feed, original.feed);
  assert.equal(live(first, { limit: 1 }).feed.hasMore, true);
  assert.ok(live(first, { court: "3" }).feed.items.every((e) => e.court === "3"));
  assert.doesNotMatch(
    JSON.stringify(live(first)),
    /INTERNAL|Player 2"|00000000-0000|assignment|referee|round-end|rulesHash/,
  );
  control(first, 4, "freeze");
  assert.equal(live(first).status, "stale");
  assert.throws(() => play(first, 4, "miss"), /locked/);
  assert.throws(
    () => accept(candidate(snapshot(first), 4, toss("miss"), "blocked", { paper: "sheet" })),
    /locked/,
  );
  control(first, 4, "reconcile");
  const paper = candidate(snapshot(first), 4, toss("miss"), "restored", {
    paper: "INTERNAL paper sheet 4.1",
  });
  accept(paper);
  assert.equal(accept(paper).duplicate, true);
  control(first, 4, "restore");
  assert.equal(live(first).status, "live");
  assert.doesNotMatch(JSON.stringify(live(first)), /INTERNAL/);
  for (const [table, id, field, off, on] of [
    ["projects", project, "published", "false", "true"],
    ["project_deployments", link, "visibility", "private", "public"],
    ["sessions", first, "visibility", "private", "public"],
    ["sessions", first, "audience", "restricted", "all"],
    ["convention_editions", edition, "verification_status", "needs_review", "official"],
  ]) {
    const change = (v) => sql(`update ${table} set ${field}='${v}' where id='${id}'`);
    change(off);
    assert.equal(published(first), null);
    change(on);
    assert.ok(published(first));
  }
  manage(snapshot(first), { kind: "broadcast", enabled: false });
  assert.equal(published(first), null);
  manage(snapshot(first), { kind: "broadcast", enabled: true });
  assert.equal(published(randomUUID()), null);
});

test("independent live sessions, terminal correction, advancement, supervisor lock and replay", () => {
  const b = snapshot(second);
  assign(b, [5, 3]);
  grant(second, 1, 4);
  grant(second, 2, 5);
  beginMatch(second, 5);
  beginMatch(second, 3);
  publish(second);
  play(second, 5, "feet", "shared");
  assert.ok(live(second).feed.items.every((e) => e.id.startsWith(second + "/")));
  assert.ok(live(first).feed.items.every((e) => e.id.startsWith(first + "/")));
  const held = live(second);
  legs(
    first,
    4,
    "feet",
    "snout",
    "miss",
    { kind: "toss", observation: { kind: "snout", hex: true, style: true }, confirmed: true },
    "feet",
    "miss",
  );
  assert.equal(match(snapshot(first), 4).method, "target");
  play(first, 5, "miss", "loss");
  assert.equal(match(snapshot(first), 5).method, "immaculate");
  play(first, 5, { kind: "undo", targetId: "loss", reason: "INTERNAL review" });
  assert.equal(match(snapshot(first), 2).b, null);
  play(first, 5, "miss", "decider");
  legs(first, 6, "immaculate", "feet", "immaculate", "miss");
  play(first, 7, "sitting");
  const semis = snapshot(first);
  assert.equal(match(semis, 6).winner, match(semis, 6).b);
  assert.equal(match(semis, 7).method, "sitting");
  verifyResults(semis);
  const late = candidate(semis, 5, { kind: "undo", targetId: "decider", reason: "Review" });
  assign(semis, [2, 3]);
  beginMatch(first, 2);
  assert.throws(() => accept(late), /Downstream/);
  assert.throws(() => play(first, 5, { kind: "undo", targetId: "decider", reason: "Review" }), /supervisor/);
  legs(
    first,
    2,
    { kind: "toss", observation: { kind: "snout", hex: true, style: true }, confirmed: true },
    "miss",
  );
  const forfeit = snapshot(first);
  assert.equal(match(forfeit, 2).method, "skunk");
  manage(forfeit, {
    kind: "forfeit",
    matchId: match(forfeit, 3).id,
    winner: match(forfeit, 3).b,
    reason: "INTERNAL withdrawal",
  });
  assign(snapshot(first), [1]);
  beginMatch(first, 1);
  play(first, 1, "sitting", "championship");
  const done = snapshot(first);
  verifyResults(done);
  assert.equal(live(first).champion, live(first).matches[0].A);
  assert.equal(live(first).runnerUp, live(first).matches[0].B);
  assert.equal(live(first).matches.find((m) => m.method === "forfeit").score, null);
  assert.equal(live(first).finalized, false);
  assert.deepEqual(live(second).feed, held.feed);
  const correction = candidate(done, 1, { kind: "undo", targetId: "championship", reason: "attempt" });
  manage(done, { kind: "sign", confirmed: true });
  assert.throws(() => accept(correction), /locked/);
  assert.equal(published(first), null);
  assert.throws(
    () => preview(first, base(first, 3, { replace: true }), snapshot(first).tournament.seq),
    /Stale/,
  );
  manage(snapshot(first), { kind: "broadcast", enabled: true });
  assert.equal(live(first).finalized, true);
  assert.deepEqual(snapshot(first).matches, done.matches);
});

test("timed and overtime results survive replay, locking and another edition", () => {
  // Supply deterministic authoritative time instead of sleeping five minutes.
  function timed(slot, command, elapsed) {
    const s = snapshot(second);
    s.nowMs = match(s, slot).setup.startedAtMs + elapsed;
    return accept(candidate(s, slot, command));
  }
  const expire = { kind: "expire", confirmed: true };
  timed(5, expire, 300000);
  timed(5, toss("miss"), 300001);
  assert.equal(match(snapshot(second), 5).method, "time");
  timed(3, expire, 300000);
  timed(3, toss("feet"), 300001);
  timed(3, toss("snout"), 300002);
  assert.equal(match(snapshot(second), 3).method, "overtime");
  assign(snapshot(second), [2]);
  beginMatch(second, 2);
  legs(second, 2, "feet", "immaculate", "immaculate", "sitting");
  assign(snapshot(second), [1]);
  beginMatch(second, 1);
  legs(second, 1, "immaculate", "miss");
  const done = snapshot(second);
  verifyResults(done);
  manage(done, { kind: "sign", confirmed: true });
  publish(second);
  const history = live(second);
  assert.equal(history.matches.length, 7);
  assert.equal(history.finalized, true);
  assert.equal(history.matches.filter((m) => m.method === "bye").length, 3);
  assert.ok(history.matches.every((m) => m.winner));
  publish(other);
  assert.notEqual(live(other).editionId, history.editionId);
  assert.equal(live(other).champion, null);
  assert.deepEqual(live(second).matches, history.matches);
  assert.deepEqual(live(second).feed, history.feed);
  assert.equal(personalState(), personal);
  const newEdition = sql(
    "select id from convention_editions where id not in (select edition_id from project_deployments) and start_at is not null limit 1",
  );
  assert.ok(newEdition);
  sql(claims(1) + `select activate_project_deployment('${project}','${newEdition}');`);
  assert.deepEqual(live(second).matches, history.matches);
  assert.deepEqual(live(second).feed, history.feed);
  const corrupted = structuredClone(done);
  match(corrupted, 1).state.position.score.A++;
  assert.throws(() => verifyResults(corrupted), /Replay mismatch/);
});

test("authenticated HTTP boundary rechecks the caller and uses trusted evidence and uncached public windows", async () => {
  const { fixture, db } = await import("../contracts/offline.mjs");
  fixture.client = { auth: { getUser: globalThis.contractUser }, from: db.from };
  const courtApi = await import("@/app/api/donk-toss/court/route");
  const spectator = await import("@/app/api/donk-toss/live/route");
  const desk = await import("@/app/api/admin/donk-toss/route");
  const get = (q) => new Request("https://example.invalid/?" + new URLSearchParams(q));
  const post = (body) =>
    new Request("https://example.invalid/", { method: "POST", body: JSON.stringify(body) });
  const s = snapshot(third);
  assign(s, [2]);
  grant(third, 1, 4);
  beginMatch(third, 2);
  const q = { sessionId: third, court: "1" };
  let operations = 0;
  db.rpc = async (name, args) => {
    operations++;
    try {
      return { data: call(name, args), error: null };
    } catch (error) {
      return { data: null, error: { code: error.message.match(/\b(42501|P0001)\b/)?.[1] } };
    }
  };
  try {
    assert.equal((await courtApi.GET(get(q))).status, 404);
    fixture.user = { id: user(4), is_anonymous: true };
    assert.equal((await courtApi.GET(get(q))).status, 404);
    assert.equal(operations, 0);
    // Simulate a cached PostgREST eligibility row. PostgreSQL must still
    // revalidate it and the assignment despite this stale outer read.
    fixture.tables.my_referee_sessions = [{ id: third, court: "1" }];
    fixture.tables.public_project_sessions = [{ id: third }];
    fixture.user = { id: user(5) };
    assert.equal((await courtApi.GET(get(q))).status, 404);
    fixture.user = { id: user(4) };
    const read = await courtApi.GET(get(q));
    assert.equal(read.status, 200);
    assert.equal(read.headers.get("cache-control"), "private, no-store");
    const { game, assignment, rules } = await read.json();
    const request = {
      ...q,
      assignment,
      matchId: game.id,
      id: "client",
      expectedRevision: 0,
      rulesHash: rules.hash,
      rulesVersion: rules.version,
      command: toss("feet"),
    };
    assert.equal((await courtApi.POST(post({ ...request, actorId: user(8) }))).status, 400);
    assert.equal(
      (await courtApi.POST(post({ ...request, command: { ...request.command, points: 100 } }))).status,
      400,
    );
    assert.equal((await courtApi.POST(post(request))).status, 200);
    const retry = await (await courtApi.POST(post(request))).json();
    assert.equal(retry.duplicate, true);
    assert.equal(retry.state.revision, 1);
    assert.equal((await courtApi.POST(post({ ...request, command: toss("miss") }))).status, 409);
    grant(third, 1, 6);
    assert.equal((await courtApi.POST(post(request))).status, 404);
    assert.equal((await spectator.GET(get(q))).status, 404);
    publish(third);
    const response = await spectator.GET(get(q));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    const data = await response.json();
    assert.equal(data.feed.items.at(-1).provisional, 2);
    assert.doesNotMatch(JSON.stringify(data), /referee|actorId|request|evidence|assignment/);
    sql(`update sessions set audience='restricted' where id='${third}'`);
    assert.equal((await spectator.GET(get({ ...q, after: "0" }))).status, 404);
    sql(`update sessions set audience='all' where id='${third}'`);
    sql(`update project_deployments set visibility='private',active=false where id='${link}'`);
    assert.equal((await spectator.GET(get(q))).status, 404);
    sql(
      `update project_deployments set visibility='public',active=true,operator_id='${user(2)}' where id='${link}'`,
    );
    fixture.user = { id: user(2), email: "editor@example.invalid" };
    fixture.tables.profiles = [{ id: user(2), role: "editor" }];
    fixture.tables.sessions = [{ id: third }, { id: other }];
    assert.equal((await desk.GET(get({ sessionId: other }))).status, 404);
    const response2 = await desk.GET(get({ sessionId: third }));
    assert.equal(response2.status, 200);
    const operator = await response2.json();
    assert.equal("actions" in operator, false);
    assert.deepEqual(operator.controls, []);
    grant(third, 1, 2);
    const own = await (await desk.GET(get({ sessionId: third }))).json();
    assert.equal(own.controls[0].undo, "client");
    const pause = {
      ...request,
      assignment: own.controls[0].assignment,
      id: "pause",
      expectedRevision: 1,
      command: { kind: "pause", reason: "Safety" },
    };
    const paused = await courtApi.POST(post(pause));
    assert.equal((await paused.json()).state.clock.paused, true);
    const resumed = await courtApi.POST(
      post({ ...pause, id: "resume", expectedRevision: 2, command: { kind: "resume", reason: "Resolved" } }),
    );
    assert.equal((await resumed.json()).state.clock.paused, false);
    assert.equal(
      (
        await desk.POST(
          post({
            sessionId: third,
            seq: snapshot(third).tournament.seq,
            command: { kind: "freeze", matchId: game.id, reason: "Safety" },
          }),
        )
      ).status,
      200,
    );
    assert.equal(match(snapshot(third), 2).manual, true);
  } finally {
    delete db.rpc;
  }
});

test("an approved projector can show restricted and private finals while public discovery, brackets, scores and feeds stay closed", async () => {
  const { fixture, db } = await import("../contracts/offline.mjs");
  const venue = await import("@/app/api/donk-toss/venue/route");
  const spectator = await import("@/app/api/donk-toss/live/route");
  const directory = await import("@/app/api/donk-toss/directory/route");
  const sid = initialize(2, { link: standalone, courts: 1 });
  const get = (q = {}) =>
    new Request("https://example.invalid/?" + new URLSearchParams({ sessionId: sid, ...q }));
  const setMode = async (mode, seq = snapshot(sid).tournament.seq) =>
    venue.POST(
      new Request("https://example.invalid/", {
        method: "POST",
        body: JSON.stringify({ sessionId: sid, seq, mode, hold: 7 }),
      }),
    );
  const owner = { id: admin, email: "operator@example.invalid" };
  fixture.client = { auth: { getUser: globalThis.contractUser }, from: db.from };
  fixture.tables.profiles = [
    { id: admin, role: "admin" },
    { id: user(2), role: "editor" },
  ];
  fixture.tables.sessions = [{ id: sid }];
  fixture.tables.events = [];
  fixture.tables.public_convention_editions = [{ id: edition, timezone: "America/New_York" }];
  // Deliberately stale first-stage eligibility for the target; the final SQL gates must still deny it.
  fixture.tables.public_project_sessions = [sid, first, second, other].map((id) => ({ id }));
  db.rpc = async (name, args) => {
    try {
      return { data: call(name, args), error: null };
    } catch (error) {
      return { data: null, error: { code: error.message.match(/\b(42501|P0001)\b/)?.[1] } };
    }
  };
  try {
    fixture.user = owner;
    assert.equal((await venue.GET(get())).status, 404);
    assert.equal((await setMode("championship")).status, 409);
    assign(snapshot(sid), [1]);
    grant(sid, 1, 4);
    beginMatch(sid, 1);
    legs(sid, 1, "feet", "miss");
    const game = match(snapshot(sid), 1);
    assert.equal((await setMode("bracket")).status, 409);
    assert.equal((await setMode("standby")).status, 409);
    assert.equal((await setMode("auto", 0)).status, 409);
    assert.equal((await setMode("auto")).status, 200);
    assert.equal((await venue.GET(get())).status, 200);
    assert.equal(published(sid), null);
    publish(sid);
    assert.equal((await spectator.GET(get())).status, 200);
    assert.equal((await setMode("championship")).status, 200);
    for (const policy of ["audience='restricted'", "audience='all',visibility='private'"]) {
      sql("update sessions set " + policy + " where id='" + sid + "'");
      fixture.user = owner;
      const response = await venue.GET(get());
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "private, no-store");
      const board = await response.json();
      assert.equal(board.mode, "championship");
      assert.equal(board.hold, 7);
      assert.equal(board.matches[0].id, game.id);
      assert.deepEqual(board.matches[0].score, { A: 2, B: 0 });
      assert.deepEqual(board.feed.items.at(-1).net, { points: 2, side: "A" });
      assert.equal(board.matches[0].B, "Seed 2");
      assert.doesNotMatch(JSON.stringify(board), /Player 2|referee|actorId|request|assignment|receipt/);
      assert.equal((await spectator.GET(get())).status, 404);
      fixture.user = { id: user(2), email: "editor@example.invalid" };
      assert.equal((await venue.GET(get())).status, 404);
      assert.equal((await setMode("off")).status, 404);
      fixture.user = null;
      assert.equal((await venue.GET(get())).status, 404);
      assert.equal((await setMode("auto")).status, 404);
      assert.equal(
        sql("set role anon; select count(*) from public_project_sessions where id='" + sid + "'"),
        "0",
      );
      assert.equal(published(sid), null);
      for (const query of [{}, { matchId: game.id }, { court: "1", after: 0 }, { before: 99, limit: 1 }]) {
        const hidden = await spectator.GET(get(query));
        assert.equal(hidden.status, 404);
        assert.equal(hidden.headers.get("cache-control"), "private, no-store");
        assert.deepEqual(await hidden.json(), { error: "Tournament unavailable." });
      }
      const rows = await (await directory.GET()).json();
      assert.ok(!rows.some((r) => r.id === sid));
      assert.deepEqual(new Set(rows.map((r) => r.id)), new Set([first, second, other]));
      assert.ok(
        rows
          .filter((r) => r.linkId === link)
          .every((r) => r.editionId === edition && r.status === "completed"),
      );
      assert.equal(rows.find((r) => r.id === other).linkId, standalone);
    }
    fixture.user = owner;
    assert.equal((await setMode("off")).status, 200);
    assert.equal((await venue.GET(get())).status, 404);
    assert.equal(match(snapshot(sid), 1).revision, game.revision);
    assert.equal(personalState(), personal);
  } finally {
    delete db.rpc;
  }
});

const { prepareReview } = await import("@/lib/donk-toss/tournament");
function reviewArgs(s, slot, kind = "review", extra = {}) {
  const m = match(s, slot);
  const slots = [];
  for (let n = slot; n; n = Math.floor(n / 2)) slots.push(n);
  const input = management.parse({
    sessionId: s.session.id,
    seq: s.tournament.seq,
    command: {
      kind,
      slots,
      matchId: m.id,
      reason: "PRIVATE adjudication",
      confirmed: true,
      ...(m.review ? { reviewId: m.review.id } : {}),
      ...extra,
    },
  });
  return {
    p_actor: admin,
    p_session: s.session.id,
    p_seq: s.tournament.seq,
    p_command: prepareReview(s, admin, input.command),
  };
}
const review = (...args) => call("donk_review", reviewArgs(...args));

test("concurrent review, downstream suspension, correction, independent branch and signed replay", async () => {
  const sid = initialize(8);
  const sibling = snapshot(first);
  publish(sid);
  assign(snapshot(sid), [4, 5, 6, 7]);
  for (const n of [1, 2, 3, 4]) {
    grant(sid, n, n + 3);
    beginMatch(sid, n + 3);
  }
  for (const n of [4, 5]) play(sid, n, "sitting");
  assign(snapshot(sid), [2]);
  beginMatch(sid, 2);
  play(sid, 2, "feet");
  const before = snapshot(sid);
  const stale = candidate(before, 2, toss("miss"));
  const open = reviewArgs(before, 4);
  assert.throws(() => call("donk_review", { ...open, p_actor: user(4) }), /42501/);
  assert.throws(() => reviewArgs(before, 4, "review", { reason: " " }));
  assert.throws(() => reviewArgs(before, 4, "review", { slots: [4] }), /impact/);
  await assert.rejects(race(statement("donk_review", open)), /stale review/);
  const held = snapshot(sid);
  assert.deepEqual(
    held.matches.filter((m) => m.review_count).map((m) => m.slot),
    [1, 2, 4],
  );
  assert.ok(match(held, 2).state.clock.paused);
  assert.equal(held.actions.filter((a) => a.kind === "review").length, 1);
  assert.throws(() => accept(stale), /42501/);
  assert.throws(() => play(sid, 2, "sitting"), /supervisor/);
  assert.throws(() => review(held, 5), /overlapping/);
  assert.throws(() => control(sid, 2, "freeze"), /review/);
  assert.throws(
    () =>
      manage(held, { kind: "forfeit", matchId: match(held, 2).id, winner: match(held, 2).a, reason: "Late" }),
    /review/,
  );
  const publicHeld = live(sid);
  assert.equal(publicHeld.status, "under review");
  assert.doesNotMatch(JSON.stringify(publicHeld), /PRIVATE|previous|reviewId|reason/);
  assert.equal(publicHeld.matches.find((g) => g.slot === 2).status, "review");
  play(sid, 6, "sitting");
  play(sid, 7, "sitting");
  assert.throws(() => review(held, 4, "uphold"), /stale review/);
  const replacement = match(before, 4).b;
  const ruling = reviewArgs(snapshot(sid), 4, "correct", { winner: replacement });
  assert.throws(() =>
    call("donk_review", { ...ruling, p_command: { ...ruling.p_command, reviewId: randomUUID() } }),
  );
  call("donk_review", ruling);
  const corrected = snapshot(sid);
  verifyResults(corrected);
  assert.equal(match(corrected, 2).a, replacement);
  assert.equal(match(corrected, 2).setup, null);
  assert.equal(match(corrected, 4).method, "ruling");
  assert.equal(match(corrected, 3).a, match(corrected, 6).winner);
  assert.deepEqual(corrected.actions.slice(0, before.actions.length), before.actions);
  assert.equal(corrected.actions.at(-1).receipt.previous[1].state.clock.paused, true);
  assert.doesNotMatch(JSON.stringify(live(sid)), /PRIVATE|previous|reviewId/);
  assign(corrected, [2, 3]);
  beginMatch(sid, 2);
  assert.throws(() => accept(stale));
  beginMatch(sid, 3);
  play(sid, 2, "sitting");
  play(sid, 3, "sitting");
  assign(snapshot(sid), [1]);
  beginMatch(sid, 1);
  play(sid, 1, "sitting");
  const finished = snapshot(sid);
  review(finished, 4);
  assert.equal(live(sid).champion, null);
  assert.throws(() => manage(snapshot(sid), { kind: "sign", confirmed: true }), /Review/);
  review(snapshot(sid), 4, "uphold");
  verifyResults(snapshot(sid));
  manage(snapshot(sid), { kind: "sign", confirmed: true });
  assert.throws(() => review(snapshot(sid), 4), /locked/);
  assert.deepEqual(snapshot(first).matches, sibling.matches);
});

test("separate holds retain shared dependencies, block start, uphold and supervised replay rotate writers", () => {
  const sid = initialize(4);
  assign(snapshot(sid), [2, 3]);
  for (const slot of [2, 3]) {
    grant(sid, slot - 1, slot + 2);
    beginMatch(sid, slot);
    play(sid, slot, "sitting");
  }
  assign(snapshot(sid), [1]);
  review(snapshot(sid), 2);
  review(snapshot(sid), 3);
  assert.equal(match(snapshot(sid), 1).review_count, 2);
  review(snapshot(sid), 2, "uphold");
  assert.throws(() => beginMatch(sid, 1), /review/);
  review(snapshot(sid), 3, "uphold");
  beginMatch(sid, 1);
  play(sid, 1, "feet");
  review(snapshot(sid), 1);
  review(snapshot(sid), 1, "uphold");
  assert.ok(match(snapshot(sid), 1).state.clock.paused);
  play(sid, 1, { kind: "resume", reason: "Clear" });
  play(sid, 1, "sitting");
  review(snapshot(sid), 2);
  review(snapshot(sid), 2, "replay");
  const reset = snapshot(sid);
  assert.equal(match(reset, 1).winner, null);
  assert.equal(match(reset, 1).a, null);
  assert.equal(match(reset, 1).b, match(reset, 3).winner);
  for (const slot of [2, 1]) {
    assign(snapshot(sid), [slot]);
    beginMatch(sid, slot);
    play(sid, slot, "sitting");
  }
  const final = snapshot(sid);
  assert.equal(
    final.actions.filter((a) => a.kind === "score" && a.match_id === match(final, 2).id).length,
    2,
  );
  verifyResults(final);
  manage(final, { kind: "sign", confirmed: true });
});

test("competing private draft saves share one session and cannot overwrite a newer draw", async () => {
  const sid = randomUUID();
  const { replace, ...setup } = base(sid, 0);
  const command = {
    ...setup,
    kind: "saveDraft",
    paste: "Pending entrant",
    schedule: { ...setup.schedule, starts_at: null, ends_at: null },
  };
  const { link: owner, ...draft } = management.parse({ sessionId: sid, seq: 0, command }).command;
  const args = { p_session: sid, p_actor: admin, p_link: owner, p_seq: 0, p_draw: draft };
  assert.throws(() => call("donk_preview", { ...args, p_actor: user(5) }), /42501/);
  const [a, b] = await race(statement("donk_preview", args));
  assert.equal(a, b);
  const saved = snapshot(sid);
  assert.equal(saved.tournament.seq, 1);
  assert.deepEqual(saved.tournament.preview, draft);
  assert.equal(published(sid), null);
  assert.throws(() => call("donk_preview", { ...args, p_link: standalone }), /42501/);

  const draw = createDraw(sid, base(sid, 2));
  const write = (p_draw) => statement("donk_preview", { ...args, p_seq: 1, p_draw });
  await assert.rejects(race(write(draw), write({ ...draft, paste: "Late edit" })), /Stale or started/);
  assert.deepEqual(snapshot(sid).tournament.preview, draw);
  confirm(snapshot(sid));
  assert.equal(snapshot(sid).tournament.draw_id, draw.token);
  assert.equal(published(sid), null);
});
