import test from "node:test";
import assert from "node:assert/strict";
import "./offline.mjs";
const { when, countdown, localTime, publicText } = await import(
  "@/lib/deployments/presentation"
);
const { nextTask } = await import("@/lib/deployments/next-task");

const dates = {
  timezone: "America/New_York",
  date_precision: "date_only",
  start_at: "2027-03-13T00:00:00Z",
  end_at: "2027-03-15T00:00:00Z",
};
test("calendar dates keep the local final day through the spring DST change", () => {
  const { label, clock } = when(dates, Date.parse("2027-03-11T18:30Z"));
  assert.match(label, /March 13.*15, 2027/);
  assert.equal(countdown(clock, clock.now), "2 days to go");
  assert.equal(clock.start, Date.parse("2027-03-13T05:00Z"));
  assert.equal(
    countdown(clock, Date.parse("2027-03-16T03:59Z")),
    "Happening now",
  );
  assert.equal(countdown(clock, Date.parse("2027-03-16T04:00Z")), "Wrapped up");
});
test("exact dates, countdown and activity times use the venue zone", () => {
  const { label, clock } = when(
    {
      ...dates,
      date_precision: "exact",
      start_at: "2027-03-15T01:00Z",
      end_at: "2027-03-15T02:00Z",
    },
    Date.parse("2027-03-15T00:01Z"),
  );
  assert.equal(label, "March 14, 2027");
  assert.equal(countdown(clock, clock.now), "59m to go");
  assert.equal(countdown(clock, clock.now + 60000), "58m to go");
  assert.match(localTime(dates.end_at, dates.timezone), /Mar 14.*8:00 PM EDT/);
});
test("unknown dates and disrupted editions never invent a countdown", () => {
  for (const patch of [
    { date_precision: "unknown" },
    { status: "cancelled" },
    { status: "postponed" },
    { start_at: null },
    { start_at: "not a date" },
  ])
    assert.equal(when({ ...dates, ...patch }).clock, null);
  assert.equal(
    when({ ...dates, timezone: "bogus" }).clock.start,
    Date.parse(dates.start_at),
  );
});
test("presentation drops imported objects, placeholders and technical values", () => {
  for (const s of [
    null,
    {},
    ["Name"],
    '{"hotel":"test"}',
    "not_suiting",
    "[object Object]",
    "2027-05-01T15:30:00Z",
    "America/Toronto",
    "Tactical Deployment Plan created from the Dusk Convention Catalog.",
  ])
    assert.equal(publicText(s), "");
  assert.equal(publicText("  Bring spare paws! "), "Bring spare paws!");
});
test("shortcut picks actionable leaves by lateness, requirement, date, then stable order", () => {
  const now = Date.parse("2027-01-02");
  const task = (id, patch = {}) => ({
    id,
    required: true,
    status: "todo",
    ...patch,
  });
  const children = [
    task("b", { parent_task_id: "a" }),
    task("c", { status: "done" }),
    task("d", { status: "skipped" }),
  ];
  const rows = [
    task("a", { due_at: "2026-01-01" }),
    ...children,
    task("optional", { required: false, due_at: "2027-01-03" }),
  ];
  assert.equal(nextTask(rows, now).id, "b");
  assert.equal(
    nextTask(
      [...rows, task("late", { required: false, due_at: "2027-01-01" })],
      now,
    ).id,
    "late",
  );
  assert.equal(
    nextTask([...rows, task("urgent", { due_at: "2027-01-04" })], now).id,
    "urgent",
  );
  assert.equal(nextTask([task("z"), task("x")], now).id, "x");
  assert.equal(nextTask(children.slice(1), now), null);
});
