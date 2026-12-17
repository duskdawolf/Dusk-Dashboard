import test from "node:test";
import assert from "node:assert/strict";
import "./offline.mjs";
const { compareAppearances, visibleAppearances } = await import("@/lib/next-stop/appearances");

function appearance(id, status, changes = {}) {
  return {
    id, title: id, event_id: "event", attendance_status: status, starts_at: "2027-01-01T18:00Z",
    show_in_find_dusk: true, feature_on_next_stop: true, next_stop_priority: 0, ...changes,
  };
}
test("Next Stop ranks attendance before manual priority and excludes ineligible public appearances", () => {
  const order = ["hosting", "performing", "going", "maybe", "not_going"];
  const rows = order.map((status, i) => appearance(status, status, { next_stop_priority: i })).reverse();
  assert.deepEqual([...rows].sort(compareAppearances).map(row => row.id), order);
  const eligible = visibleAppearances([...rows, appearance("invalid", "other"),
    appearance("hidden", "hosting", { show_in_find_dusk: false, feature_on_next_stop: false }),
    appearance("undated", "going", { starts_at: null })]);
  assert.deepEqual(eligible.map(row => row.id), order.slice(0, 4));
});
test("ties use higher priority, earlier instant then stable ID regardless of input order", () => {
  const rows = [
    appearance("b", "going"), appearance("priority", "going", { next_stop_priority: 1 }),
    appearance("a", "going", { starts_at: "2027-01-01T13:00-05:00" }),
    appearance("earlier", "going", { starts_at: "2027-01-01T17:59Z" }),
  ];
  for (const input of [rows, [...rows].reverse()])
    assert.deepEqual(visibleAppearances(input).map(row => row.id), ["priority", "earlier", "a", "b"]);
});
