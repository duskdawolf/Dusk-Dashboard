import { DateTime } from "luxon";

export type Timing = {
  start_at?: string | null;
  end_at?: string | null;
  date_precision?: string | null;
  timezone?: string | null;
  status?: string | null;
};

export function timeZone(name?: string | null) {
  return name && DateTime.now().setZone(name).isValid ? name : "UTC";
}

export function localTime(value: string, zone?: string | null) {
  const d = DateTime.fromISO(value, { zone: timeZone(zone) });
  return d.isValid
    ? d.setLocale("en-US").toFormat("ccc, LLL d · h:mm a ZZZZ")
    : "";
}

// Calendar dates in the Directory are literal days, including midnight UTC
// imports. Only exact instants should shift with the convention's time zone.
export function when(t: Timing, now = Date.now()) {
  const zone = timeZone(t.timezone);
  const dateOnly = t.date_precision === "date_only";
  const read = (value?: string | null) =>
    DateTime.fromISO(dateOnly ? value?.slice(0, 10) || "" : value || "", {
      zone,
    });
  const start = read(t.start_at);
  const finish = read(t.end_at);
  const end = finish.isValid && finish >= start ? finish : start;
  const today = DateTime.fromMillis(now, { zone }).startOf("day");
  const label =
    !start.isValid || t.date_precision === "unknown"
      ? ""
      : new Intl.DateTimeFormat("en-US", {
          timeZone: zone,
          month: "long",
          day: "numeric",
          year: "numeric",
        }).formatRange(start.toJSDate(), end.toJSDate());
  const status =
    t.status === "cancelled"
      ? "Canceled"
      : t.status === "postponed"
        ? "Postponed"
        : "";
  const through = (
    dateOnly || !finish.isValid ? end.endOf("day") : end
  ).toMillis();
  const days = Math.round(start.startOf("day").diff(today, "days").days);
  return {
    label,
    year: label ? start.year : null,
    month: label ? start.month : null,
    status,
    clock:
      !label || status
        ? null
        : {
            start: start.toMillis(),
            end: through,
            dateOnly,
            days,
            midnight: today.plus({ days: 1 }).toMillis(),
            now,
          },
  };
}
export type Clock = NonNullable<ReturnType<typeof when>["clock"]>;
export function countdown(clock: Clock, now: number) {
  if (now > clock.end) return "Wrapped up";
  if (now >= clock.start) return "Happening now";
  if (clock.dateOnly || clock.days > 1)
    return clock.days === 1 ? "Tomorrow" : clock.days + " days to go";
  const minutes = Math.ceil((clock.start - now) / 60000);
  const hours = Math.floor(minutes / 60);
  return (hours ? hours + "h " : "") + (minutes % 60) + "m to go";
}

// Hide legacy catalog boilerplate and structured imports. Render text only.
export function publicText(value: unknown) {
  if (typeof value !== "string") return "";
  const text = value.trim();
  if (
    !text ||
    /^(?:[\[{]|null$|undefined$|n\/?a$|none$|unknown$|tba$|tbd$|not[_ ](?:set|available)$|Tactical Deployment Plan created from the Dusk Convention Catalog\.?$)/i.test(
      text,
    ) ||
    /\b\d{4}-\d\d-\d\dT\d\d:|\[object Object\]|\b(?:America|Europe|Pacific|Asia|Australia|Africa|Atlantic|Indian)\/[A-Za-z_]+|^[a-z]+(?:_[a-z]+)+$/i.test(
      text,
    )
  )
    return "";
  return text;
}

// Universal Apple Maps links open the native app on iPhone. Use an explicit
// destination only, never device location, booking notes or private IDs.
export function venueMap(venue?: {
  venue_address?: string | null;
  venue_name?: string | null;
  location?: string | null;
} | null) {
  const address = publicText(venue?.venue_address);
  const name = publicText(venue?.venue_name);
  const city = publicText(venue?.location);
  const destination = address || (name && city && name !== city ? name + ", " + city : "");
  return destination ? "https://maps.apple.com/?q=" + encodeURIComponent(destination) : "";
}
