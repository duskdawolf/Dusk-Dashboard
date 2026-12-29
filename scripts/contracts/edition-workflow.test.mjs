import test from "node:test";
import assert from "node:assert/strict";
import "./offline.mjs";
const { planFacts, planTiming } = await import("@/lib/deployments/plan-facts");
const { controlPath, localInput, sessionTime, zoneLabel } = await import("@/lib/donk-toss/schedule");

const zone = "America/New_York";
const edition = {
  verification_status: "official",
  name: "Local convention",
  date_precision: "date_only",
  start_at: "2027-01-14T00:00:00Z",
  end_at: "2027-01-17T00:00:00Z",
  timezone: zone,
  venue_name: "Hotel",
  status: "scheduled",
};
const plan = { id: "p", title: "Personal title", location: "Old address", start_at: "2025-05-02T17:00:00Z" };

test("official corrections reach planning lists without changing personal titles or stored data", () => {
  const row = planFacts({ ...plan, convention_editions: [edition] });
  assert.equal(row.title, plan.title);
  assert.equal(row.location, edition.venue_name);
  assert.equal(row.start_at, edition.start_at);
  assert.equal(planTiming(row).clock.end, Date.parse("2027-01-18T04:59:59.999Z"));
  assert.equal(planTiming({ ...row, editionStatus: "cancelled" }).clock, null);
  assert.ok(!("convention_editions" in row));
  assert.equal(plan.start_at, "2025-05-02T17:00:00Z");
});

test("unverified and standalone events retain personal fields", () => {
  for (const linked of [null, { ...edition, verification_status: "needs_review" }]) {
    const row = planFacts({ ...plan, convention_editions: linked });
    assert.equal(row.start_at, plan.start_at);
    assert.equal(row.location, plan.location);
    assert.ok(!row.conventionName);
  }
});

test("local tournament input is anchored to the edition and retains saved seconds", () => {
  assert.equal(localInput("2027-01-15T22:00:00Z", zone), "2027-01-15T17:00");
  assert.equal(sessionTime("2027-07-15T17:00", zone).iso, "2027-07-15T21:00:00.000Z");
  assert.equal(sessionTime("2027-01-15T17:00", zone, "2027-01-15T22:00:17Z").iso, "2027-01-15T22:00:17Z");
  assert.equal(sessionTime("", zone).iso, null);
  assert.match(zoneLabel({ ...edition, timezone: null }), /UTC/);
});

test("missing and repeated hours require an explicit valid time", () => {
  assert.match(sessionTime("2027-03-14T02:30", zone).error, /does not exist/);
  const fall = sessionTime("2027-11-07T01:30", zone);
  assert.equal(fall.iso, null);
  assert.equal(fall.choices.length, 2);
  for (const choice of fall.choices)
    assert.equal(sessionTime("2027-11-07T01:30", zone, choice.iso).iso, choice.iso);
});

test("independent session links route to their shared parent", () => {
  assert.equal(controlPath("link"), "/dashboard/donk-toss?linkId=link");
  for (const id of ["day", "night"])
    assert.equal(controlPath("link", id), controlPath("link") + "&sessionId=" + id);
});
