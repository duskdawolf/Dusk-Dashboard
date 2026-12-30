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
