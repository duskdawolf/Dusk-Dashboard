import { publicTournamentsEnabled } from "@/lib/donk-toss/publication";
import { createUserSupabaseClient } from "@/lib/supabase/server";
import { failure, reply, rpc } from "@/lib/donk-toss/server";

export type Listing = {
  id: string;
  linkId: string;
  editionId: string;
  edition: string;
  editionStart: string;
  title: string;
  start: string;
  end: string;
  room: string | null;
  status: "upcoming" | "live" | "completed";
  signed: boolean;
  slug?: string;
  timezone?: string | null;
};

export async function GET() {
  if (!publicTournamentsEnabled()) return reply([]);
  try {
    const db = await createUserSupabaseClient();
    const visible = await db.from("public_project_sessions").select("id");
    if (visible.error) throw visible.error;
    if (!visible.data?.length) return reply([]);
    const ids = new Set(visible.data.map((row) => row.id));
    const rows = ((await rpc("donk_directory", {})) as Listing[]).filter((row) => ids.has(row.id));
    if (!rows.length) return reply([]);
    const editionIds = [...new Set(rows.map((row) => row.editionId))];
    const [events, editions] = await Promise.all([
      db
        .from("events")
        .select("slug,convention_edition_id")
        .eq("published", true)
        .in("convention_edition_id", editionIds),
      db.from("public_convention_editions").select("id,timezone").in("id", editionIds),
    ]);
    const zones = new Map(editions.data?.map((e) => [e.id, e.timezone]));
    return reply(
      rows.map((row) => ({
        ...row,
        timezone: zones.get(row.editionId) ?? null,
        slug: events.data?.find((e) => e.convention_edition_id === row.editionId)?.slug,
      })),
    );
  } catch (error) {
    return failure(error);
  }
}
