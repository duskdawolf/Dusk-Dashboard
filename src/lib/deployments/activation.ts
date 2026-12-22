import { getDashboardUser } from "@/lib/auth";
import { createAlpha7SupabaseAdmin } from "@/lib/alpha7/supabase-admin";
import { ensureConPrep } from "@/lib/alpha92/event-lifecycle";
import { getPublicEdition } from "@/lib/convention-directory/server";
import { DateTime } from "luxon";

// Preserve the configured operations allowlist in addition to dashboard roles.
export async function requirePlanner() {
  const user = await getDashboardUser();
  if (!user) throw new Error("UNAUTHORIZED");
  if (!plannerAllowed(user.email)) throw new Error("FORBIDDEN");
  return user;
}
export function plannerAllowed(email: string) {
  const allow = (process.env.DUSK_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return !allow.length || allow.includes(email.toLowerCase());
}

export function isPastEdition(e: {
  date_precision?: string;
  timezone?: string | null;
  start_at?: string | null;
  end_at?: string | null;
}) {
  const boundary = e.end_at || e.start_at;
  if (!boundary) return false;
  if (e.date_precision !== "date_only")
    return Date.parse(boundary) < Date.now();
  const local = DateTime.now().setZone(e.timezone || "UTC");
  return (
    boundary.slice(0, 10) <
    (local.toISODate() || new Date().toISOString().slice(0, 10))
  );
}

export async function planEdition(id: string, owner: string) {
  const db = createAlpha7SupabaseAdmin();
  const ed = await getPublicEdition(db, id);
  if (!ed || !ed.start_at || ed.status !== "scheduled" || isPastEdition(ed))
    throw new Error("Invalid edition. Check the official dates and status.");
  const existing = async () => {
    const result = await db
      .from("events")
      .select("id,owner_user_id,convention_edition_id")
      .eq("convention_edition_id", id)
      .limit(2);
    if (result.error) throw result.error;
    if (result.data.length > 1)
      throw new Error("Invalid link. Review the duplicate edition in Events.");
    return result.data[0];
  };
  let event = await existing();
  if (!event) {
    // The edition ID is immutable. The unique slug serializes competing creates.
    // Never delete a winner if the second step times out. A retry resumes it.
    const result = await db
      .from("events")
      .insert({
        slug: "convention-" + ed.id,
        title: ed.name,
        start_at: ed.start_at,
        end_at: ed.end_at || null,
        location: ed.location || ed.venue_address || ed.venue_name || null,
        event_theme: ed.theme || null,
        tag: "Convention",
        tags: ["Convention"],
        event_type: "convention",
        convention_edition_id: ed.id,
        quarter:
          "q" + (Math.floor(new Date(ed.start_at).getUTCMonth() / 3) + 1),
        owner_user_id: owner,
        published: false,
        route_visible: false,
        suiting_mode: "not_suiting",
      })
      .select("id,owner_user_id,convention_edition_id")
      .single();
    if (result.error && result.error.code !== "23505") throw result.error;
    event = result.data ?? (await existing());
  }
  if (!event || event.owner_user_id !== owner) throw new Error("FORBIDDEN");
  const prep = await ensureConPrep({ event, userId: owner });
  return { event: { id: event.id }, prep: { id: prep.id } };
}
