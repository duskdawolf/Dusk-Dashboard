import { z } from "zod";
import { getDashboardUser } from "@/lib/auth";
import { canManage, denied, failure, reply, rpc, snapshot } from "@/lib/donk-toss/server";
import { venueProjection } from "@/lib/donk-toss/projection";

const settings = z.strictObject({
  sessionId: z.uuid(),
  seq: z.int().nonnegative(),
  mode: z.enum(["off", "auto", "bracket", "standby", "championship"]),
  hold: z.int().min(3).max(20),
});

async function operator(session: string) {
  const user = await getDashboardUser();
  return user && (await canManage("sessions", session)) ? user.id : null;
}
export async function GET(request: Request) {
  try {
    const id = z.uuid().parse(new URL(request.url).searchParams.get("sessionId"));
    const actor = await operator(id);
    if (!actor) return denied();
    const state = await snapshot(id, actor, "operator");
    const board = state && venueProjection(state);
    return board ? reply(board) : denied();
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    const { sessionId, seq, mode, hold } = settings.parse(await request.json());
    const actor = await operator(sessionId);
    if (!actor) return denied();
    return reply({
      seq: await rpc("donk_display", {
        p_session: sessionId,
        p_actor: actor,
        p_seq: seq,
        p_mode: mode,
        p_hold: hold,
      }),
    });
  } catch (error) {
    return failure(error);
  }
}
