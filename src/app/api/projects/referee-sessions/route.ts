import { createUserSupabaseClient } from "@/lib/supabase/server";

// An assigned referee need not have dashboard privileges.
export async function GET() {
  const db = await createUserSupabaseClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user || user.is_anonymous)
    return Response.json({ error: "Sign in required." }, { status: 401 });

  const result = await db.from("my_referee_sessions")
    .select("id,title,starts_at,ends_at,room,court").order("starts_at").order("id").order("court");
  if (result.error)
    return Response.json({ error: "Assignments unavailable." }, { status: 503 });
  return Response.json({ sessions: result.data }, { headers: { "Cache-Control": "private, no-store" } });
}
