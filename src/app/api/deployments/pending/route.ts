import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePlanner } from "@/lib/deployments/activation";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { alpha7ErrorResponse } from "@/lib/alpha7/auth";

const id = z.string().uuid();
const requestBody = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("import"),
      userId: id,
      ids: z.array(id).max(100),
    })
    .strict(),
  z
    .object({
      action: z.literal("set"),
      userId: id,
      key: z.string().max(60),
      pending: z.boolean(),
    })
    .strict(),
]);

const reply = (body: object, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

async function sync(request?: Request) {
  try {
    const { id: userId } = await requirePlanner();
    const db = createAdminSupabaseClient();
    if (request) {
      const parsed = requestBody.safeParse(
        await request.json().catch(() => null),
      );
      if (!parsed.success) return reply({ error: "Invalid selection." }, 400);
      const body = parsed.data;
      // The client ID only guards against a session switch between tabs.
      if (body.userId !== userId)
        return reply({ error: "Account changed. Reload." }, 403);
      const options = { onConflict: "user_id,selection" };
      if (body.action === "import") {
        // Ignore deleted IDs and never overwrite an explicit cancellation.
        const existing = await db
          .from("convention_editions")
          .select("id")
          .in("id", body.ids);
        if (existing.error) throw existing.error;
        if (existing.data.length) {
          const result = await db.from("pending_editions").upsert(
            existing.data.map((e) => ({
              user_id: userId,
              edition_id: e.id,
              pending: true,
            })),
            { ...options, ignoreDuplicates: true },
          );
          if (result.error) throw result.error;
        }
      } else {
        const lookup = /^lookup:([\da-f-]{36}):(\d{4})$/i.exec(body.key);
        if (
          lookup
            ? !id.safeParse(lookup[1]).success ||
              +lookup[2] < 1900 ||
              +lookup[2] > 2200
            : !id.safeParse(body.key).success
        )
          return reply({ error: "Invalid selection." }, 400);
        const result = await db.from("pending_editions").upsert(
          {
            user_id: userId,
            pending: body.pending,
            ...(lookup
              ? { series_id: lookup[1], lookup_year: +lookup[2] }
              : { edition_id: body.key }),
          },
          options,
        );
        if (result.error) throw result.error;
      }
    }
    const result = await db
      .from("pending_editions")
      .select("selection")
      .eq("user_id", userId)
      .eq("pending", true);
    if (result.error) throw result.error;
    return reply({ userId, ids: result.data.map((row) => row.selection) });
  } catch (error) {
    const status = alpha7ErrorResponse(error).status;
    return reply(
      { error: "Could not sync pending choices. Please retry." },
      status,
    );
  }
}
export function GET() {
  return sync();
}
export function POST(request: Request) {
  return sync(request);
}
