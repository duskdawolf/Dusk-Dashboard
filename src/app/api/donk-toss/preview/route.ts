import { publicTournamentsEnabled } from "@/lib/donk-toss/publication";
import { demoSchema, exhibition } from "@/lib/donk-toss/exhibition";

export async function POST(request: Request) {
  if (!publicTournamentsEnabled())
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  try {
    const raw = await request.text();
    if (raw.length > 48000) return new Response(null, { status: 413 });
    const data = exhibition(demoSchema.parse(JSON.parse(raw)));
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message =
      error instanceof Error && error.message === "Terminal confirmation required"
        ? error.message
        : "Review the throw or reset the exhibition.";
    return Response.json({ error: message }, { status: 409 });
  }
}
