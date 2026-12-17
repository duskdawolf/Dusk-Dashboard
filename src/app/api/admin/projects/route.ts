import { getDashboardUser } from "@/lib/auth";
import { createUserSupabaseClient } from "@/lib/supabase/server";
import {
  ProjectCommand, readProjectWorkspace, runProjectCommand, WorkspaceQuery,
} from "@/lib/projects/operations";

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function failure(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : null;
  if (code === "42501") return reply({ error: "Project access denied." }, 403);
  if (code === "PGRST116") return reply({ error: "Record unavailable." }, 404);
  if (code === "23505") return reply({ error: "Record already exists." }, 409);
  if (code === "23514" || code === "23503")
    return reply({ error: "Check the project, official edition and session details." }, 422);
  return reply({ error: "Project operations unavailable." }, 503);
}

export async function GET(request: Request) {
  if (!await getDashboardUser()) return reply({ error: "Operator required." }, 403);
  const query = WorkspaceQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return reply({ error: "Select one valid workspace." }, 400);
  try {
    const data = await readProjectWorkspace(await createUserSupabaseClient(), query.data);
    return data ? reply(data) : reply({ error: "Workspace unavailable." }, 404);
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const user = await getDashboardUser();
  if (!user) return reply({ error: "Operator required." }, 403);
  const input = ProjectCommand.safeParse(await request.json().catch(() => null));
  if (!input.success) return reply({ error: "Invalid project command." }, 400);
  if (user.role !== "admin" && !["createSession", "replaceSession"].includes(input.data.action))
    return reply({ error: "Administrator required." }, 403);
  try {
    const { data, error } = await runProjectCommand(await createUserSupabaseClient(), input.data);
    return error ? failure(error) : reply(data);
  } catch (error) {
    return failure(error);
  }
}
