import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./offline.mjs";
const { createClient } = await import("@supabase/supabase-js");
const { GET, POST } = await import("@/app/api/admin/projects/route");
const { GET: assignments } = await import("@/app/api/projects/referee-sessions/route");
const { conventionForDeployment } = await import("@/lib/convention-directory/server");

const projectId = "12345678-1234-4234-9234-123456789001";
const editionId = "12345678-1234-4234-9234-123456789002";
const linkId = "12345678-1234-4234-9234-123456789003";
const actor = { id: "12345678-1234-4234-9234-123456789004", email: "one@example.invalid" };
const command = body => POST({ json: async () => body });
const activate = { action: "activate", projectId, editionId };
const draft = { action: "createSession", owner: { linkId }, session: { title: "Tournament" } };

// Record the real SDK's request construction in memory. The SQL tests cover
// execution, scope and locking. No PostgREST service or account is contacted.
function signIn(role, reply = () => ({})) {
  const calls = [];
  fixture.user = actor;
  fixture.tables.profiles = [{ id: actor.id, role }];
  fixture.client = createClient("https://example.invalid", "unused", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (url, init) => {
        const { pathname, searchParams } = new URL(url);
        calls.push({ pathname, searchParams, body: init.body && JSON.parse(init.body) });
        return Response.json(reply(pathname));
      },
    },
  });
  fixture.client.auth.getUser = globalThis.contractUser;
  return calls;
}

test("activation uses only the canonical project and edition RPC under the caller's session", async () => {
  const calls = signIn("admin", () => linkId);
  const result = await command(activate);
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { id: linkId });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].pathname, "/rest/v1/rpc/activate_project_deployment");
  assert.deepEqual(calls[0].body, { p_project_id: projectId, p_edition_id: editionId });
  assert.deepEqual(fixture.writes, []);
});

test("client-supplied actor, second owner, copied facts and invalid times are rejected before writes", async () => {
  const calls = signIn("admin");
  for (const bad of [
    { ...activate, operatorId: actor.id }, { ...activate, start_at: "2027-01-14" },
    { ...activate, eventId: linkId }, { ...draft, owner: { projectId, linkId } },
    { ...draft, session: { ...draft.session, visibility: "public" } },
    { ...draft, session: { ...draft.session, starts_at: "2027-01-14T09:00:00Z" } },
  ]) assert.equal((await command(bad)).status, 400);
  assert.equal((await GET(new Request(`https://example.invalid/?projectId=${projectId}&editionId=${editionId}`))).status, 400);
  assert.equal(calls.length, 0);
});

test("viewers cannot manage, editors can submit private drafts but cannot activate links", async () => {
  assert.equal((await command(activate)).status, 403);
  assert.equal((await assignments()).status, 401);
  signIn("viewer");
  assert.equal((await command(draft)).status, 403);
  const calls = signIn("editor");
  assert.equal((await command(activate)).status, 403);
  assert.equal((await command(draft)).status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].pathname, "/rest/v1/sessions");
  assert.deepEqual(calls[0].body, {
    project_deployment_id: linkId, title: "Tournament", starts_at: null, ends_at: null,
    room: null, visibility: "private", audience: "pending", submission: "draft",
  });
});

test("all workspace requests select sessions through the same foreign key and filter the selected parent", async () => {
  for (const [param, value, column] of [
    ["linkId", linkId, "id"], ["projectId", projectId, "project_id"], ["editionId", editionId, "edition_id"],
  ]) {
    const calls = signIn("admin", path => {
      if (path.endsWith("/project_deployments"))
        return [{ id: linkId, edition_id: editionId, project_id: projectId, sessions: [] }];
      if (path.endsWith("/projects")) return [{ id: projectId }];
      if (path.endsWith("/public_convention_editions")) return [{ id: editionId }];
      return [];
    });
    const result = await GET(new Request(`https://example.invalid/?${param}=${value}`));
    assert.equal(result.status, 200);
    assert.equal((await result.json()).links[0].id, linkId);
    assert.equal(calls[0].searchParams.get(column), "eq." + value);
    assert.match(calls[0].searchParams.get("select"), /sessions\(id,title/);
    assert.ok(calls.every(c => !/events|con_preps/.test(c.pathname)));
  }
});

test("referee lookup only uses the caller-filtered view, with no shared cache", async () => {
  const calls = signIn("viewer", () => []);
  const result = await assignments();
  assert.equal(result.status, 200);
  assert.match(result.headers.get("cache-control"), /no-store/);
  assert.deepEqual(calls.map(c => c.pathname), ["/rest/v1/my_referee_sessions"]);
});

test("other event types stay independent from official editions", async () => {
  const meetup = { event_type: "meetup" };
  assert.equal((await conventionForDeployment(null, meetup)).convention_edition_id, null);
  await assert.rejects(conventionForDeployment(null, { ...meetup, convention_edition_id: editionId }), /non-con/);
});
