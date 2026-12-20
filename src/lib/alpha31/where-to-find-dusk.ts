import { visibleAppearances } from "@/lib/next-stop/appearances";
import { createAlpha7SupabaseAdmin } from "@/lib/alpha7/supabase-admin";

export type WhereToFindDuskItem = {
  id: string;
  source: "schedule" | "manual";
  title: string;
  startsAt: string | null;
  timeLabel: string | null;
  location: string | null;
  role: string | null;
  suiting: string | null;
  featureOnNextStop: boolean;
  showInFindDusk: boolean;
  line: string;
};

export type WhereToFindDusk = {
  eventId: string;
  deploymentSuiting: string;
  manualNote: string | null;
  scheduleItems: WhereToFindDuskItem[];
  publicLines: string[];
  nextStopLines: string[];
};

function suitLabel(mode: string) {
  if (mode === "fullsuiting") return "Fullsuiting";
  if (mode === "partialing") return "Partialing";
  return "Not suiting";
}

function roleLabel(status: string) {
  if (status === "maybe") return "Maybe";
  if (status === "hosting") return "Hosting";
  if (status === "performing") return "Performing";
  return null;
}

function timeLabel(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: process.env.DUSK_HOME_TIMEZONE ?? "America/New_York",
  }).format(new Date(value));
}

function splitManual(value?: string | null) {
  if (!value) return [];
  return value
    .replace(/\r/g, "")
    .split(/\n|•|;/g)
    .map((part) => part.trim().replace(/^[-*]\s*/, ""))
    .filter(Boolean);
}

export async function buildWhereToFindDusk(
  eventId: string,
  audience: "public" | "operator" = "public",
): Promise<WhereToFindDusk> {
  const supabase = createAlpha7SupabaseAdmin();

  let query = supabase.from("events")
    .select("id,suiting_mode,find_me_notes").eq("id", eventId);
  if (audience === "public") query = query.eq("published", true);
  const { data: event, error: eventError } = await query.maybeSingle();
  if (eventError) throw eventError;
  if (!event) throw new Error("FORBIDDEN");

  const { data: rows, error: rowsError } = await supabase
    .from("deployment_sub_events")
    .select("id,title,starts_at,location,room,suiting_mode,attendance_status,show_in_find_dusk,feature_on_next_stop")
    .eq("event_id", eventId);
  if (rowsError) throw rowsError;

  const deploymentSuiting = String(event.suiting_mode ?? "not_suiting");

  const scheduleItems: WhereToFindDuskItem[] = visibleAppearances(rows ?? [])
    .map((row) => {
      const effectiveSuit =
        row.suiting_mode === "inherit"
          ? deploymentSuiting
          : row.suiting_mode;

      const location = row.room || row.location || null;
      const role = roleLabel(row.attendance_status);

      const line = [
        `${timeLabel(row.starts_at)} — ${row.title}`,
        location ? `@ ${location}` : null,
        suitLabel(effectiveSuit),
        role,
      ]
        .filter(Boolean)
        .join(" · ");

      return {
        id: row.id,
        source: "schedule" as const,
        title: row.title,
        startsAt: row.starts_at,
        timeLabel: timeLabel(row.starts_at),
        location,
        role,
        suiting: suitLabel(effectiveSuit),
        featureOnNextStop: row.feature_on_next_stop === true,
        showInFindDusk: row.show_in_find_dusk === true,
        line,
      };
    });

  const manualLines = splitManual(event.find_me_notes);

  const publicLines = [
    ...scheduleItems.filter(item => item.showInFindDusk).map(item => item.line),
    ...manualLines,
  ];

  // Both opt-ins establish eligibility. Neither can outrank attendance.
  const nextStopLines = [
    ...scheduleItems.map(item => item.line),
    ...manualLines,
  ].slice(0, 5);

  if (!publicLines.length) {
    publicLines.push(
      `Deployment default: ${suitLabel(deploymentSuiting)}`,
    );
  }

  if (!nextStopLines.length) {
    nextStopLines.push(
      `Deployment default: ${suitLabel(deploymentSuiting)}`,
    );
  }

  return {
    eventId,
    deploymentSuiting,
    manualNote: event.find_me_notes ?? null,
    scheduleItems,
    publicLines,
    nextStopLines,
  };
}
