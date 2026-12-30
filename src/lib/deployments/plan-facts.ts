import { when, type Timing } from "./presentation";

// Shared read projection for authorized lists. Never spread an entire joined
// edition into a response. Personal titles and operational state stay on the plan.
export const editionFields =
  "convention_editions(name,start_at,end_at,date_precision,timezone,status,location,venue_name,venue_address,verification_status)" as const;
type Official = Timing & {
  name?: string;
  verification_status?: string;
  location?: string | null;
  venue_name?: string | null;
  venue_address?: string | null;
};

export function planFacts<
  T extends Timing & {
    id: string;
    title: string;
    location?: string | null;
    convention_editions?: Official | Official[] | null;
  },
>(plan: T) {
  const { convention_editions: joined, ...event } = plan;
  const edition = Array.isArray(joined) ? joined[0] : joined;
  if (edition?.verification_status !== "official")
    return {
      ...event,
      timezone: plan.timezone,
      editionStatus: undefined,
      conventionName: undefined,
    };
  return {
    ...event,
    conventionName: edition.name,
    start_at: edition.start_at,
    end_at: edition.end_at,
    date_precision: edition.date_precision,
    timezone: edition.timezone,
    location: edition.location || edition.venue_address || edition.venue_name || null,
    editionStatus: edition.status,
  };
}

export function planTiming(plan: Timing & { editionStatus?: string | null }, now = Date.now()) {
  return when({ ...plan, status: plan.editionStatus }, now);
}

// Give Overview and the Ops picker the same default. An explicit workspace
// selection still wins, including when reviewing a completed plan.
type Plan = {
  id: string;
  status: string | null;
  event: Timing & { id: string; editionStatus?: string | null };
};
export function orderedPlans<T extends Plan>(plans: T[], now = Date.now()) {
  return plans
    .map((plan) => {
      const timing = planTiming(plan.event, now);
      const { clock } = timing;
      const closed = ["complete", "completed", "cancelled", "canceled"].includes(plan.status ?? "");
      const rank = closed || !clock ? 3 : clock.end < now ? 2 : clock.start > now ? 1 : 0;
      return { plan, rank, timing };
    })
    .sort((a, b) => {
      const delta = (a.timing.clock?.start ?? 0) - (b.timing.clock?.start ?? 0);
      return (
        a.rank - b.rank ||
        (a.rank === 1 ? delta : -delta) ||
        a.plan.event.id.localeCompare(b.plan.event.id) ||
        a.plan.id.localeCompare(b.plan.id)
      );
    });
}
