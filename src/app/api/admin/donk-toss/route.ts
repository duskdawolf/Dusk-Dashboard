import { publicTournamentsEnabled } from "@/lib/donk-toss/publication";
import type { TournamentLink } from "@/lib/donk-toss/schedule";
import { z } from "zod";
import { getDashboardUser } from "@/lib/auth";
import { createUserSupabaseClient } from "@/lib/supabase/server";
import { canManage, denied, failure, reply, rpc, snapshot } from "@/lib/donk-toss/server";
import { createDraw, management, prepareManagement, prepareReview } from "@/lib/donk-toss/tournament";

const query = z.union([
  z.strictObject({ editionId: z.uuid() }),
  z.strictObject({ linkId: z.uuid() }),
  z.strictObject({ sessionId: z.uuid() }),
  z.strictObject({ search: z.string().trim().max(100).optional() }),
]);

export async function GET(request: Request) {
  try {
    const user = await getDashboardUser();
    if (!user) return denied();
    const q = query.parse(Object.fromEntries(new URL(request.url).searchParams));
    if ("linkId" in q) {
      if (!(await canManage("project_deployments", q.linkId))) return denied();
      return reply(await rpc("donk_list", { p_actor: user.id, p_link: q.linkId }));
    }
    if ("sessionId" in q) {
      if (!(await canManage("sessions", q.sessionId))) return denied();
      const s = await snapshot(q.sessionId, user.id, "operator");
      if (!s) return denied();
      const { actions, ...rest } = s;
      // An operator gets scoring controls only on courts they currently officiate.
      const controls = s.matches.flatMap((m) => {
        const grant = s.courts.find((c) => c.court === m.court && c.referee === user.id);
        if (
          !grant ||
          m.review_count ||
          !m.setup ||
          m.manual ||
          m.method === "forfeit" ||
          s.tournament?.signed_at
        )
          return [];
        const active: string[] = [];
        for (const entry of actions) {
          if (entry.match_id !== m.id || entry.attempt !== m.attempt || entry.kind !== "score") continue;
          const { id, command } = entry.receipt.request;
          if (command.kind === "undo") active.pop();
          if (command.kind === "toss") active.push(id);
        }
        return [{ matchId: m.id, assignment: grant.assignment, undo: active.at(-1) }];
      });
      return reply({
        ...rest,
        operatorId: user.id,
        canAssign: user.role === "admin",
        controls,
        started: actions.length > 0,
      });
    }
    const db = await createUserSupabaseClient();
    const eligible = () =>
      db
        .from("public_convention_editions")
        .select("id,name,start_at,end_at,timezone,date_precision")
        .eq("status", "scheduled")
        .not("verified_at", "is", null)
        .not("start_at", "is", null);
    const editionId = "editionId" in q ? q.editionId : undefined;
    const search = "search" in q ? q.search : undefined;
    const [project, editions] = await Promise.all([
      db.from("projects").select("id,name").eq("slug", "donk-toss").eq("status", "active").maybeSingle(),
      editionId
        ? eligible().eq("id", editionId)
        : eligible()
            .ilike("search_text", "%" + (search ?? "") + "%")
            .order("start_at", { ascending: false })
            .limit(100),
    ]);
    if (project.error || editions.error) throw project.error || editions.error;
    const active: TournamentLink[] = [];
    // Only the landing page and the edition shortcut need the operator's links.
    // The authenticated client applies both assignment and session RLS.
    if (project.data && search === undefined && (!editionId || editions.data.length)) {
      let query = db
        .from("project_deployments")
        .select("id,edition_id,sessions(id,title,starts_at,room,submission,audience,visibility)")
        .eq("project_id", project.data.id)
        .eq("active", true)
        .order("starts_at", { referencedTable: "sessions", nullsFirst: false })
        .order("title", { referencedTable: "sessions" })
        .order("id", { referencedTable: "sessions" });
      if (editionId) query = query.eq("edition_id", editionId);
      const links = await query;
      if (links.error) throw links.error;
      // Active editions can be outside the first page of directory search.
      const byId = new Map(editions.data.map((e) => [e.id, e]));
      const missing = links.data.map((l) => l.edition_id).filter((id) => !byId.has(id));
      if (missing.length) {
        const more = await eligible().in("id", missing);
        if (more.error) throw more.error;
        for (const e of more.data) byId.set(e.id, e);
      }
      for (const link of links.data) {
        const edition = byId.get(link.edition_id);
        if (edition) active.push({ id: link.id, edition, sessions: link.sessions });
      }
      active.sort(
        (a, b) => Date.parse(a.edition.start_at) - Date.parse(b.edition.start_at) || a.id.localeCompare(b.id),
      );
    }
    return reply({
      active,
      project: project.data,
      editions: editions.data,
      canSetVisibility: user.role === "admin",
      publicEnabled: publicTournamentsEnabled(),
    });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getDashboardUser();
    if (!user) return denied();
    const input = management.parse(await request.json());
    const { command, sessionId, seq } = input;
    if (command.kind === "broadcast" && command.enabled && !publicTournamentsEnabled())
      return reply({ error: "Public tournament coverage is locked." }, 403);
    const args = { p_actor: user.id, p_session: sessionId, p_seq: seq };
    if (command.kind === "preview" || command.kind === "saveDraft") {
      if (!(await canManage("project_deployments", command.link))) return denied();
      // donk_preview locks the session, checks link ownership and sequence,
      // and rejects changes to initialized draws without explicit replacement.
      const { link, ...setup } = command;
      const draw = command.kind === "preview" ? createDraw(sessionId, command) : setup;
      return reply({ seq: await rpc("donk_preview", { ...args, p_link: link, p_draw: draw }) });
    }
    if (!(await canManage("sessions", sessionId))) return denied();
    const s = await snapshot(sessionId, user.id, "operator");
    if (!s?.tournament) return denied();
    if ("slots" in command) {
      const review = prepareReview(s, user.id, command);
      return reply({ seq: await rpc("donk_review", { ...args, p_command: review }) });
    }
    return reply({ seq: await rpc("donk_manage", { ...args, p_command: prepareManagement(s, input) }) });
  } catch (error) {
    return failure(error);
  }
}
