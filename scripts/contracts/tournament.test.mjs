import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { fixture, db } from "./offline.mjs";
const { projectWorkspace, tournamentContext } = await import("./tournament.mjs");
const { conventionForDeployment } = await import("@/lib/convention-directory/server");

const edition = {
  id: "12345678-1234-1234-1234-123456789001", series_id: "series", edition_key: "winter",
  edition_year: 2027, verified_at: "2026-01-01T00:00Z", status: "scheduled",
  start_at: "2027-01-01T00:00Z", name: "Synthetic Convention",
};
const second = { ...edition, id: "12345678-1234-1234-1234-123456789002", edition_key: "summer" };
const pending = { ...edition, id: "12345678-1234-1234-1234-123456789003", verification_status: "needs_review" };
const project = { id: "donk", published: true };
const pair = { id: "winter-donk", project_id: project.id, edition_id: edition.id, active: true };
const sessions = ["Tournament", "After Dark"].map((title, index) => ({
  id: "s" + index, title, project_deployment_id: pair.id, notes: "private",
  starts_at: "2027-01-01T18:00Z", ends_at: "2027-01-01T19:00Z",
}));
const grants = sessions.map((s, i) => ({ session_id: s.id, court_id: "A", user_id: "u" + i, active: true }));
const context = (links = [pair], rows = sessions, id = edition.id, parent = project) =>
  tournamentContext(db, parent, id, links, rows);
beforeEach(() => {
  // Only the official projection exists in the double. No events, preps or writes.
  fixture.tables.public_convention_editions = [edition, second];
});
test("both entry points resolve one link and two sessions without personal deployment access", async () => {
  const result = await context();
  assert.deepEqual(result.project.links, [result.workspace.id]);
  assert.deepEqual(result.convention.links, result.project.links);
  assert.deepEqual(result.workspace, { id: pair.id, editionId: edition.id, projectId: project.id, sessions: ["s0", "s1"] });
  assert.deepEqual(projectWorkspace({ id: "independent" }, [pair]).links, []);
  assert.deepEqual(fixture.reads, ["public_convention_editions"]);
  assert.deepEqual(fixture.writes, []);
});
test("same year does not imply identity, mismatched and duplicate pairs or sessions fail closed", async () => {
  const other = { ...pair, id: "other", edition_id: second.id };
  assert.equal((await context([pair, other], [], second.id)).workspace.id, "other");
  for (const links of [[], [other], [{ ...pair, active: false }], [pair, { ...pair, id: "duplicate" }]])
    await assert.rejects(context(links), /active pair/);
  await assert.rejects(context([pair], [{ ...sessions[0], project_deployment_id: other.id }]), /scope/);
  await assert.rejects(context([pair], [sessions[0], sessions[0]]), /scope/);
});
test("unverified, cancelled or undated editions cannot activate, non-conventions stay independent", async () => {
  await assert.rejects(context([], [], pending.id), /Official/);
  for (const change of [{ status: "cancelled" }, { start_at: null }]) {
    fixture.tables.public_convention_editions = [{ ...edition, ...change }];
    await assert.rejects(context(), /Official/);
  }
  const meetup = { event_type: "meetup" };
  assert.equal((await conventionForDeployment(db, meetup)).convention_edition_id, null);
  await assert.rejects(conventionForDeployment(db, { ...meetup, convention_edition_id: edition.id }), /non-con/);
});
test("each official can score only their active session and court, including after reassignment", async () => {
  const { session } = await context();
  for (const grant of grants) {
    const actor = { role: "referee", userId: grant.user_id };
    for (const row of sessions)
      assert.equal(Boolean(session(actor, row.id, "A", grants)?.score), row.id === grant.session_id);
    assert.equal(session(actor, grant.session_id, "B", grants), null);
    assert.equal(session(actor, grant.session_id, "A", [{ ...grant, active: false }]), null);
    assert.equal(session(actor, grant.session_id, "A", [{ ...grant, user_id: "replacement" }]), null);
  }
  const operator = { role: "operator", userId: "op", linkIds: [pair.id] };
  assert.ok(session(operator, "s0").manage);
  assert.equal(session({ ...operator, linkIds: ["another"] }, "s0"), null);
  assert.equal(session(operator, "missing"), null);
});
test("public projection requires every publication gate, valid times and explicit audience", async () => {
  const published = { ...pair, visibility: "public" };
  const live = { ...sessions[0], visibility: "public", audience: "all" };
  const read = async (link, row, parent) =>
    (await context([link], [row], edition.id, parent)).session({ role: "public" }, row.id);
  assert.equal(await read(pair, live), null);
  assert.equal(await read(published, live, { ...project, published: false }), null);
  for (const patch of [{ visibility: "private" }, { visibility: "unlisted" }, { audience: "restricted" }, { ends_at: null }])
    assert.equal(await read(published, { ...live, ...patch }), null);
  assert.deepEqual(await read(published, live), { id: live.id, title: live.title, startsAt: live.starts_at });
});
