import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./offline.mjs";
const { compareAppearances, visibleAppearances } = await import("@/lib/next-stop/appearances");

function appearance(id, status, changes = {}) {
  return {
    id, title: id, event_id: "event", attendance_status: status, starts_at: "2027-01-01T18:00Z",
    show_in_find_dusk: true, feature_on_next_stop: true, next_stop_priority: 0, ...changes,
  };
}
test("Next Stop ignores manual priority and excludes ineligible public appearances", () => {
  const order = ["hosting", "performing", "going", "maybe", "not_going"];
  const rows = order.map((status, i) => appearance(status, status, { next_stop_priority: i })).reverse();
  assert.deepEqual([...rows].sort(compareAppearances).map(row => row.id), order);
  const eligible = visibleAppearances([...rows, appearance("invalid", "other"),
    appearance("hidden", "hosting", { show_in_find_dusk: false, feature_on_next_stop: false }),
    appearance("undated", "going", { starts_at: null })]);
  assert.deepEqual(eligible.map(row => row.id), order.slice(0, 4));
});
test("ties use earlier instant then stable ID regardless of priority or input order", () => {
  const rows = [
    appearance("b", "going"), appearance("priority", "going", { next_stop_priority: 1 }),
    appearance("a", "going", { starts_at: "2027-01-01T13:00-05:00" }),
    appearance("earlier", "going", { starts_at: "2027-01-01T17:59Z" }),
  ];
  for (const input of [rows, [...rows].reverse()])
    assert.deepEqual(visibleAppearances(input).map(row => row.id), ["earlier", "a", "b", "priority"]);
});

const { buildWhereToFindDusk } = await import("@/lib/alpha31/where-to-find-dusk");
const { getNextStopState } = await import("@/lib/next-stop/state");

test("the live builder ranks the eligible pool before the five-line cut, keeping poster-only rows off the public schedule", async () => {
  fixture.tables.events = [{ id: "event", published: true, find_me_notes: "Additional note" }];
  const rows = [
    appearance("Maybe slot", "maybe", { next_stop_priority: 999 }),
    appearance("Absent", "not_going"),
    appearance("Going", "going"),
    appearance("Performing", "performing"),
    appearance("Poster", "hosting", { show_in_find_dusk: false, next_stop_priority: -50 }),
    appearance("First", "hosting", { feature_on_next_stop: false, starts_at: "2027-01-01T17:00Z" }),
    appearance("Hidden", "hosting", { show_in_find_dusk: false, feature_on_next_stop: false }),
  ];
  fixture.tables.deployment_sub_events = rows;
  const result = await buildWhereToFindDusk("event");
  assert.deepEqual(result.scheduleItems.map(item => item.id), ["First", "Poster", "Performing", "Going", "Maybe slot"]);
  assert.deepEqual(result.nextStopLines, result.scheduleItems.map(item => item.line));
  assert.match(result.nextStopLines.at(-1), /Maybe slot.*Maybe/);
  assert.doesNotMatch(result.publicLines.join(" "), /Poster|Hidden|Absent/);
  assert.equal(result.publicLines.at(-1), "Additional note");
  rows.reverse().forEach((row, i) => { row.next_stop_priority = i * 10; });
  assert.deepEqual((await buildWhereToFindDusk("event")).nextStopLines, result.nextStopLines);
});

test("unpublished events are rejected by public appearance reads before accessing their schedules", async () => {
  fixture.tables.events = [{ id: "event", published: false }];
  await assert.rejects(buildWhereToFindDusk("event"), /FORBIDDEN/);
  assert.deepEqual(fixture.reads, ["events"]);
});

test("saved wording refreshes from real appearances and only effective changes mark posters stale", async () => {
  const event = { id: "event", published: true, route_visible: true,
    next_stop_copy: { headline: "Keep", findMeItems: ["obsolete"] } };
  fixture.tables.events = [event];
  const rows = [appearance("A", "going"), appearance("B", "hosting")];
  fixture.tables.deployment_sub_events = rows;
  event.next_stop_source_hash = (await getNextStopState("event")).sourceHash;
  event.next_stop_asset_url = "https://example.invalid/poster";
  rows[0].next_stop_priority = 100;
  assert.equal((await getNextStopState("event")).stale, false);
  rows[0].attendance_status = "hosting";
  const state = await getNextStopState("event");
  assert.equal(state.stale, true);
  assert.equal(state.copy.headline, "Keep");
  assert.match(state.copy.findMeItems[0], /— A /);
  assert.deepEqual(fixture.writes, []);
});

test("route neighbors ignore stored order, exclude unpublished rows and resolve timestamp ties by ID", async () => {
  const base = { published: true, route_visible: true, start_at: "2027-02-01T18:00Z" };
  fixture.tables.events = [
    { ...base, id: "b", title: "A", route_order: 1 },
    { ...base, id: "event", start_at: "2027-01-01T18:00Z", route_order: 3 },
    { ...base, id: "hidden", published: false, start_at: "2027-01-03T18:00Z", route_order: 4 },
    { ...base, id: "a", title: "Z", route_order: 2 },
  ];
  fixture.tables.deployment_sub_events = [];
  const { route } = await getNextStopState("event");
  assert.deepEqual(route.next.map(row => row.id), ["a", "b"]);
  assert.deepEqual(route.previous, []);
});
