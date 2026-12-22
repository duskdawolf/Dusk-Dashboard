import { publicTournamentsEnabled } from "@/lib/donk-toss/publication";
import { z } from "zod";
import { getDashboardUser } from "@/lib/auth";
import { createUserSupabaseClient } from "@/lib/supabase/server";
import { canManage, denied, failure, reply, rpc, snapshot } from "@/lib/donk-toss/server";
import { createDraw, management, prepareManagement, prepareReview } from "@/lib/donk-toss/tournament";

const query = z.union([
  z.strictObject({ editionId: z.uuid() }),
  z.strictObject({ linkId: z.uuid() }),
  z.strictObject({ sessionId: z.uuid() }),
  z.strictObject({ search: z.string().trim().max(100).default("") }),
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
      return reply({ ...rest, controls, started: actions.length > 0 });
    }
    const db = await createUserSupabaseClient();
    const eligible = db
      .from("public_convention_editions")
      .select("id,name,start_at")
      .eq("status", "scheduled")
      .not("start_at", "is", null);
    const [project, editions] = await Promise.all([
      db.from("projects").select("id,name").eq("slug", "donk-toss").eq("status", "active").maybeSingle(),
      "editionId" in q
        ? eligible.eq("id", q.editionId)
        : eligible.ilike("search_text", "%" + q.search + "%").order("start_at", { ascending: false }).limit(100),
    ]);
    if (project.error || editions.error) throw project.error || editions.error;
    let activeLinkId: string | null = null;
    if ("editionId" in q && editions.data.length && project.data) {
      // The caller's RLS scope limits editors to their own active assignments.
      const active = await db.from("project_deployments")
        .select("id")
        .eq("project_id", project.data.id)
        .eq("edition_id", q.editionId)
        .eq("active", true)
        .maybeSingle();
      if (active.error) throw active.error;
      activeLinkId = active.data?.id ?? null;
    }
    return reply({
      activeLinkId,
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
