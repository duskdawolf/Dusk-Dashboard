import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getPublicEdition } from "@/lib/convention-directory/server";

const id = z.string().uuid();
const visibility = z.enum(["private", "unlisted", "public"]);
const session = z.object({
  title: z.string().trim().min(1).max(200),
  starts_at: z.string().datetime({ offset: true }).nullable().default(null),
  ends_at: z.string().datetime({ offset: true }).nullable().default(null),
  room: z.string().trim().max(240).nullable().default(null),
  submission: z.enum(["draft", "submitted", "accepted", "declined", "cancelled"]).default("draft"),
  audience: z.enum(["pending", "all", "restricted"]).default("pending"),
  visibility: visibility.default("private"),
}).strict().refine(row => {
  if (row.visibility !== "private" && (row.submission !== "accepted" || row.audience === "pending"))
    return false;
  if (row.starts_at === null || row.ends_at === null)
    return row.starts_at === row.ends_at && row.visibility === "private";
  return Date.parse(row.ends_at) > Date.parse(row.starts_at);
}, "Provide a valid interval and confirm the audience and submission before publication.");

export const ProjectCommand = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("createProject"),
    name: z.string().trim().min(1).max(200),
    slug: z.string().max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    summary: z.string().trim().max(3000).optional(),
  }).strict(),
  z.object({ action: z.literal("activate"), projectId: id, editionId: id }).strict(),
  z.object({ action: z.literal("deactivate"), linkId: id }).strict(),
  z.object({ action: z.literal("setVisibility"), linkId: id, visibility }).strict(),
  z.object({ action: z.literal("assignOperator"), linkId: id, operatorId: id.nullable() }).strict(),
  z.object({
    action: z.literal("createSession"),
    owner: z.union([z.object({ linkId: id }).strict(), z.object({ projectId: id }).strict()]),
    session,
  }).strict(),
  z.object({ action: z.literal("replaceSession"), sessionId: id, session }).strict(),
  z.object({
    action: z.literal("assignReferee"), sessionId: id, court: z.string().trim().min(1).max(60),
    refereeId: id,
  }).strict(),
  z.object({
    action: z.literal("revokeReferee"), sessionId: id, court: z.string().trim().min(1).max(60),
    refereeId: id,
  }).strict(),
]);

type Command = z.infer<typeof ProjectCommand>;

// Always pass the requesting user's client. PostgreSQL rechecks the actual
// profile, link assignment and permitted columns on every statement.
export async function runProjectCommand(db: SupabaseClient, input: Command) {
  switch (input.action) {
    case "createProject":
      return db.from("projects").insert({
        name: input.name, slug: input.slug, summary: input.summary,
      }).select("id").single();
    case "activate": {
      const { data, error } = await db.rpc("activate_project_deployment", {
        p_project_id: input.projectId, p_edition_id: input.editionId,
      });
      return { data: error ? null : { id: data }, error };
    }
    case "deactivate":
    case "setVisibility":
    case "assignOperator": {
      const changes = input.action === "deactivate"
        ? { active: false, visibility: "private" }
        : input.action === "assignOperator"
          ? { operator_id: input.operatorId }
          : { visibility: input.visibility };
      return db.from("project_deployments").update(changes)
        .eq("id", input.linkId).select("id").single();
    }
    case "createSession": {
      const owner = "linkId" in input.owner
        ? { project_deployment_id: input.owner.linkId }
        : { project_id: input.owner.projectId };
      return db.from("sessions").insert({ ...owner, ...input.session }).select("id").single();
    }
    case "replaceSession":
      return db.from("sessions").update(input.session).eq("id", input.sessionId).select("id").single();
    case "assignReferee":
      return db.rpc("assign_session_referee", {
        p_session_id: input.sessionId, p_court: input.court, p_referee_id: input.refereeId,
      }).single();
    case "revokeReferee":
      return db.from("session_referees").update({ active: false })
        .eq("session_id", input.sessionId).eq("court", input.court).eq("referee_id", input.refereeId)
        .select("session_id,court").single();
  }
}

export const WorkspaceQuery = z.union([
  z.object({ projectId: id }).strict(),
  z.object({ editionId: id }).strict(),
  z.object({ linkId: id }).strict(),
  z.object({}).strict(),
]);

const projectFields = "id,slug,name,summary,status,published";
const sessionFields = "id,title,starts_at,ends_at,room,submission,audience,visibility";

// All three entry points embed the same sessions through the link's only FK.
// Project-only sessions are independent and never appear on an edition schedule.
export async function readProjectWorkspace(db: SupabaseClient, input: z.infer<typeof WorkspaceQuery>) {
  if (!("projectId" in input || "editionId" in input || "linkId" in input)) {
    const { data, error } = await db.from("projects").select(projectFields).order("slug");
    if (error) throw error;
    return { projects: data };
  }

  let query = db.from("project_deployments")
    .select(`id,project_id,edition_id,operator_id,active,visibility,sessions(${sessionFields})`)
    .order("id")
    .order("starts_at", { referencedTable: "sessions", nullsFirst: false })
    .order("id", { referencedTable: "sessions" });
  if ("linkId" in input) query = query.eq("id", input.linkId);
  else if ("projectId" in input) query = query.eq("project_id", input.projectId);
  else query = query.eq("edition_id", input.editionId);
  const { data: links, error } = await query;
  if (error) throw error;
  if ("linkId" in input && !links.length) return null;

  const projectId = "projectId" in input ? input.projectId : "linkId" in input ? links[0].project_id : null;
  const editionId = "editionId" in input ? input.editionId : "linkId" in input ? links[0].edition_id : null;
  const [project, edition] = await Promise.all([
    projectId ? db.from("projects").select(projectFields).eq("id", projectId).maybeSingle() : null,
    editionId ? getPublicEdition(db, editionId) : null,
  ]);
  if (project?.error) throw project.error;
  if ((projectId && !project?.data) || (editionId && !edition)) return null;
  if ("projectId" in input) {
    const { data, error } = await db.from("sessions").select(sessionFields)
      .eq("project_id", input.projectId).order("starts_at", { nullsFirst: false }).order("id");
    if (error) throw error;
    return { project: project?.data, links, standaloneSessions: data };
  }
  return { project: project?.data, edition, links };
}
