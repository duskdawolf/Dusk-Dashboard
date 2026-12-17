// R1 executable specification only. Input is a server-resolved graph, never a request body.
import { getPublicEdition } from "@/lib/convention-directory/server";

export function projectWorkspace(project, links) {
  return {
    projectId: project.id,
    links: links.filter(link => link.project_id === project.id && link.active).map(link => link.id),
  };
}

export async function tournamentContext(db, project, editionId, links, sessions) {
  const edition = await getPublicEdition(db, editionId);
  if (!edition?.verified_at || edition.status !== "scheduled" || !Number.isFinite(Date.parse(edition.start_at)))
    throw new Error("Official scheduled edition required");
  const pairs = links.filter(link => link.project_id === project.id && link.edition_id === edition.id);
  if (pairs.length !== 1 || pairs[0].active !== true) throw new Error("One active pair required");
  const [pair] = pairs;
  if (new Set(sessions.map(s => s.id)).size !== sessions.length ||
      sessions.some(s => !s.id || s.project_deployment_id !== pair.id))
    throw new Error("Invalid session scope");

  return {
    project: projectWorkspace(project, links),
    convention: { editionId: edition.id, links: links.filter(l => l.edition_id === edition.id && l.active).map(l => l.id) },
    workspace: { id: pair.id, editionId: edition.id, projectId: project.id, sessions: sessions.map(s => s.id) },

    // Operator assignments and referee grants must be resolved again on each request.
    session(actor, sessionId, courtId, assignments) {
      const session = sessions.find(s => s.id === sessionId);
      if (!session) return null;
      const scheduled = Date.parse(session.ends_at) > Date.parse(session.starts_at);
      if (actor.role === "operator" && actor.userId && actor.linkIds.includes(pair.id))
        return { id: session.id, manage: true };
      if (!scheduled) return null;
      if (actor.role === "referee" && actor.userId && courtId &&
          assignments.some(a => a.active === true && a.user_id === actor.userId &&
            a.session_id === session.id && a.court_id === courtId))
        return { id: session.id, courtId, score: true };
      if (actor.role === "public" && project.published === true && pair.visibility === "public" &&
          session.visibility === "public" && session.audience === "all")
        return { id: session.id, title: session.title, startsAt: session.starts_at };
      return null;
    },
  };
}
