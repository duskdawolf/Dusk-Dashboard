import { z } from "zod";
import { createAdminSupabaseClient, createUserSupabaseClient } from "@/lib/supabase/server";
import { Conflict } from "./tournament";
import type { Snapshot } from "./tournament";

export function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
}
export function denied() {
  return reply({ error: "Tournament unavailable." }, 404);
}
export function failure(error: unknown) {
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return reply({ error: "Check command, names, capacity, rules and schedule." }, 400);
  if (error instanceof Conflict) return reply({ error: error.message }, 409);
  if (error && typeof error === "object" && "code" in error) {
    if (error.code === "42501") return denied();
    if (["23505", "23503", "23514", "P0001", "P0002", "40001"].includes(String(error.code)))
      return reply({ error: "State changed or operation unavailable. Refresh and review." }, 409);
  }
  return reply({ error: "Unable to confirm tournament state. Reconnect and review." }, 503);
}

// The service client is only constructed after a caller-scoped read. The
// database repeats scope checks at commit, including the assignment generation.
export async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await createAdminSupabaseClient().rpc(name, args);
  if (error) throw error;
  return data;
}
export async function snapshot(
  sessionId: string,
  actor: string | null,
  mode: "operator" | "referee" | "public",
  court: string | null = null,
): Promise<Snapshot | null> {
  return rpc("donk_snapshot", { p_actor: actor, p_session: sessionId, p_mode: mode, p_court: court });
}
export async function canManage(table: "sessions" | "project_deployments", id: string) {
  const db = await createUserSupabaseClient();
  const { data, error } = await db.from(table).select("id").eq("id", id).maybeSingle();
  if (error) throw error;
  return !!data;
}
