import { publicTournamentsEnabled } from "@/lib/donk-toss/publication";
import { z } from "zod";
import { createUserSupabaseClient } from "@/lib/supabase/server";
import { denied, failure, reply, snapshot } from "@/lib/donk-toss/server";
import { court } from "@/lib/donk-toss/tournament";
import { publicProjection } from "@/lib/donk-toss/projection";

const cursor = z.coerce.number().int().nonnegative().optional();
const query = z
  .strictObject({
    sessionId: z.uuid(),
    court: court.optional(),
    matchId: z.uuid().optional(),
    after: cursor,
    before: cursor,
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .refine((q) => q.after === undefined || q.before === undefined);

export async function GET(request: Request) {
  if (!publicTournamentsEnabled()) return denied();
  try {
    const { sessionId, ...window } = query.parse(Object.fromEntries(new URL(request.url).searchParams));
    const db = await createUserSupabaseClient();
    const { data, error } = await db
      .from("public_project_sessions")
      .select("id")
      .eq("id", sessionId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return denied();
    const s = await snapshot(sessionId, null, "public");
    const projection = s && publicProjection(s, window);
    return projection ? reply(projection) : denied();
  } catch (error) {
    return failure(error);
  }
}
