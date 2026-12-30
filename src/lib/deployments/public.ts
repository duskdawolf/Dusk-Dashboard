import type { EventItem, EventQuarter } from "@/types";
import { publicText, timeZone, when } from "./presentation";

// Only called on the server with published repository rows. Never serialize
// the entire Directory record (hotels, sources, etc.) into a map marker.
export function publicDeployment(event: EventItem, now = Date.now()) {
  const edition = event.convention;
  const zone = timeZone(edition?.timezone || process.env.DUSK_HOME_TIMEZONE || "America/New_York");
  const dates = edition
    ? { ...edition, timezone: zone }
    : { start_at: event.startAt, end_at: event.endAt, timezone: zone };
  const timing = when(dates, now);
  // Keep disrupted dates in the archives, without promoting them as stops.
  const clock = timing.status ? when({ ...dates, status: null }, now).clock : timing.clock;
  const name = publicText(edition?.name) || publicText(event.title) || "Dusk on tour";
  const year = edition?.edition_year;
  const title = year && !name.includes(String(year)) ? name + " " + year : name;
  const past = !!clock && clock.end < now;
  return {
    id: event.id,
    href: "/deployments/" + encodeURIComponent(event.slug),
    title,
    name,
    zone,
    timing,
    past,
    start: clock?.start ?? null,
    onTour: !!timing.clock && !past,
    location:
      publicText(edition?.location) ||
      (edition
        ? publicText(edition.venue_name) || publicText(edition.venue_address)
        : publicText(event.location)),
    description: publicText(event.description),
    quarter: timing.month ? (("q" + Math.ceil(timing.month / 3)) as EventQuarter) : null,
  };
}

export type PublicDeployment = ReturnType<typeof publicDeployment>;

export function chronology(a: PublicDeployment, b: PublicDeployment) {
  return (a.start ?? Infinity) - (b.start ?? Infinity) || a.id.localeCompare(b.id);
}

export function mapStop(event: EventItem, stop: PublicDeployment) {
  if (
    !stop.timing.clock ||
    !stop.timing.year ||
    !stop.quarter ||
    !Number.isFinite(event.latitude) ||
    !Number.isFinite(event.longitude)
  )
    return [];
  return [
    {
      id: event.id,
      title: stop.title,
      href: stop.href,
      eventType: event.eventType,
      stateCode: event.stateCode,
      latitude: event.latitude!,
      longitude: event.longitude!,
      year: stop.timing.year,
      quarter: stop.quarter,
      start: stop.timing.clock.start,
      date: stop.timing.label,
      past: stop.past,
      location: stop.location,
      description: stop.description,
    },
  ];
}
export type MapStop = ReturnType<typeof mapStop>[number];
