import { DateTime } from "luxon";
import { timeZone, type Timing } from "@/lib/deployments/presentation";

export type Edition = Timing & { id: string; name: string; start_at: string };
export type TournamentLink = {
  id: string;
  edition: Edition;
  sessions: {
    id: string;
    title: string;
    starts_at: string | null;
    room: string | null;
    submission: string;
    audience: string;
    visibility: string;
  }[];
};

export const controlPath = (link: string, session?: string) =>
  "/dashboard/donk-toss?linkId=" + link + (session ? "&sessionId=" + session : "");

const minute = "yyyy-MM-dd'T'HH:mm";
export function localInput(iso: string | null | undefined, zone: string) {
  if (!iso) return "";
  const date = DateTime.fromISO(iso, { zone });
  return date.isValid ? date.toFormat(minute) : "";
}

// A spring-forward gap has zero possible instants. A fall-back hour has two.
// Preserve the exact saved instant (including seconds) on unrelated edits.
export function sessionTime(value: string, zone: string, previous?: string | null) {
  if (!value) return { iso: null, error: "", choices: [] };
  const date = DateTime.fromISO(value, { zone });
  if (!date.isValid || date.toFormat(minute) !== value)
    return {
      iso: null,
      error: "This time does not exist at the venue. Choose a different time.",
      choices: [],
    };
  const choices = date.getPossibleOffsets().map((d) => ({
    iso: d.toUTC().toISO()!,
    label: d.toFormat("h:mm a ZZZZ (ZZ)"),
  }));
  const saved = previous && localInput(previous, zone) === value ? previous : null;
  const iso = saved ?? (choices.length === 1 ? choices[0].iso : null);
  return { iso, choices, error: iso ? "" : "This hour occurs twice. Choose the intended time." };
}

export function zoneLabel(edition: Edition) {
  const zone = timeZone(edition.timezone);
  if (zone === "UTC") return edition.timezone === "UTC" ? "UTC" : "UTC · venue time zone unavailable";
  const name = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longGeneric" })
    .formatToParts(new Date(edition.start_at))
    .find((part) => part.type === "timeZoneName");
  return name?.value ?? zone;
}
