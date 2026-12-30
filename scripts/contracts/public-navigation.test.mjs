import test from "node:test";
import assert from "node:assert/strict";
import "./offline.mjs";
const { publicDeployment, chronology, mapStop } = await import("@/lib/deployments/public");
const { venueMap } = await import("@/lib/deployments/presentation");

const stop = {
  id: "demo",
  slug: "spring-meet",
  title: "Deployment default",
  description: "Tactical Deployment Plan created from the Dusk Convention Catalog.",
  startAt: "2019-12-01T12:00Z",
  location: "Old address",
  quarter: "q4",
  eventType: "convention",
  latitude: 45.5,
  longitude: -73.5,
  convention: {
    name: "Spring Meet",
    edition_year: 2027,
    location: "Montréal",
    venue_name: "Exhibit Hall",
    timezone: "America/Toronto",
    start_at: "2027-03-13T00:00Z",
    end_at: "2027-03-14T00:00Z",
    date_precision: "date_only",
    hotels: [{ name: "DO_NOT_SEND" }],
    sources: [{ field_name: "DO_NOT_SEND" }],
  },
};
const now = Date.parse("2027-03-15T03:59:59.999Z");

test("one public date boundary includes the last local millisecond across DST", () => {
  const view = publicDeployment(stop, now);
  assert.equal(view.title, "Spring Meet 2027");
  assert.equal(view.location, "Montréal");
  assert.equal(view.quarter, "q1");
  assert.equal(view.description, "");
  assert.equal(view.onTour, true);
  assert.equal(view.past, false);
  const next = publicDeployment(stop, now + 1);
  assert.equal(next.past, true);
  assert.equal(next.onTour, false);
  const [marker] = mapStop(stop, view);
  assert.equal(marker.date, view.timing.label);
  assert.equal(marker.year, 2027);
  assert.equal(marker.href, "/deployments/spring-meet");
  assert.doesNotMatch(JSON.stringify(marker), /DO_NOT_SEND|Old address|2019/);
});

test("undated and interrupted stops remain addressable without promotion or fabricated markers", () => {
  for (const field of [
    { date_precision: "unknown" },
    { status: "cancelled" },
    { status: "postponed" },
  ]) {
    const view = publicDeployment({ ...stop, convention: { ...stop.convention, ...field } }, now);
    assert.equal(view.onTour, false);
    assert.equal(view.href, "/deployments/spring-meet");
    assert.deepEqual(mapStop(stop, view), []);
  }
  assert.deepEqual(mapStop({ ...stop, latitude: undefined }, publicDeployment(stop, now)), []);
});

test("tour order is deterministic and hours, year and quarter follow local time", () => {
  const manual = { ...stop, convention: null, startAt: "2028-01-01T01:00Z" };
  const view = publicDeployment(manual, now);
  assert.equal(view.timing.year, 2027);
  assert.equal(view.quarter, "q4");
  assert.equal(view.location, manual.location);
  const ordered = [view, { ...view, id: "abc" }, publicDeployment({ ...stop, id: "first" }, now)];
  assert.deepEqual(
    ordered.sort(chronology).map((d) => d.id),
    ["first", "abc", "demo"],
  );
});

test("map links require a destination and never include personal details", () => {
  assert.equal(venueMap({ location: "Boston" }), "");
  assert.equal(venueMap({ ...stop.convention, venue_name: "TBA" }), "");
  assert.equal(
    venueMap(stop.convention),
    "https://maps.apple.com/?q=Exhibit%20Hall%2C%20Montr%C3%A9al",
  );
  assert.equal(
    venueMap({ venue_address: "A & B", confirmation_code: "PRIVATE" }),
    "https://maps.apple.com/?q=A%20%26%20B",
  );
});

const { orderedPlans } = await import("@/lib/deployments/plan-facts");
test("Overview and the Ops picker prefer the same current plan before future or closed work", () => {
  const plan = (id, start_at, status = "planning") => ({
    id,
    status,
    event: { id, start_at, end_at: "2027-05-05T00:00Z" },
  });
  const rows = orderedPlans(
    [
      plan("old", "2027-04-01", "completed"),
      plan("cancelled", "2027-04-03", "cancelled"),
      plan("active-b", "2027-04-02"),
      plan("active-a", "2027-04-02"),
      plan("active-earlier", "2027-04-01"),
      plan("next", "2027-05-01"),
    ],
    Date.parse("2027-04-10"),
  );
  assert.deepEqual(
    rows.filter((row) => row.rank < 2).map((row) => row.plan.id),
    ["active-a", "active-b", "active-earlier", "next"],
  );
});
