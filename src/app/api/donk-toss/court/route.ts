import { z } from "zod";
import { createUserSupabaseClient } from "@/lib/supabase/server";
import { denied, failure, reply, rpc, snapshot } from "@/lib/donk-toss/server";
import { court, prepareScore, scoreInput } from "@/lib/donk-toss/tournament";
import { refereeSnapshot } from "@/lib/donk-toss/projection";

async function assigned(sessionId: string, number: string) {
  const db = await createUserSupabaseClient();
  const {
    data: { user },
    error,
  } = await db.auth.getUser();
  if (error || !user || user.is_anonymous) return null;
  const grant = await db
    .from("my_referee_sessions")
    .select("id")
    .eq("id", sessionId)
    .eq("court", number)
    .maybeSingle();
  if (grant.error) throw grant.error;
  if (!grant.data) return null;
  const s = await snapshot(sessionId, user.id, "referee", number);
  return s && { s, actor: user.id };
}
export async function GET(request: Request) {
  try {
    const q = z
      .strictObject({ sessionId: z.uuid(), court })
      .parse(Object.fromEntries(new URL(request.url).searchParams));
    const scope = await assigned(q.sessionId, q.court);
    return scope ? reply(refereeSnapshot(scope.s, q.court)) : denied();
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    const input = scoreInput.parse(await request.json());
    const scope = await assigned(input.sessionId, input.court);
    if (!scope) return denied();
    let args;
    try {
      args = prepareScore(scope.s, scope.actor, input);
    } catch (error) {
      if (error instanceof z.ZodError) return failure(error);
      return reply(
        {
          error:
            error instanceof Error && error.message === "Terminal confirmation required"
              ? error.message
              : "Rejected. Refresh this court and review the last receipt.",
        },
        409,
      );
    }
    const { seq, duplicate, receipt } = await rpc("donk_accept", args);
    return reply({ seq, duplicate, id: receipt.request.id, state: receipt.state, effect: receipt.effect });
  } catch (error) {
    return failure(error);
  }
}
