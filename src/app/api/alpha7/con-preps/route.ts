import {
  editionFields,
  planFacts,
  planTiming,
} from "@/lib/deployments/plan-facts";
import { requirePlanner } from "@/lib/deployments/activation";
import { NextResponse } from "next/server";
import { alpha7ErrorResponse } from "@/lib/alpha7/auth";
import { createAlpha7SupabaseAdmin } from "@/lib/alpha7/supabase-admin";

export async function GET() {
  try {
    const user = await requirePlanner();
    const supabase = createAlpha7SupabaseAdmin();
    const { data: preps, error } = await supabase
      .from("con_preps")
      .select("id,event_id,status,owner_user_id,created_at");
    if (error) throw error;

    const usablePreps = (preps ?? []).filter(
      (prep) => !prep.owner_user_id || prep.owner_user_id === user.id,
    );
    const eventIds = [...new Set(usablePreps.map((prep) => prep.event_id))];
    const { data: events, error: eventError } = await supabase
      .from("events")
      .select(
        `id,owner_user_id,title,start_at,end_at,location,state_code,next_stop_asset_status,next_stop_asset_url,convention_edition_id,${editionFields}`,
      )
      .in("id", eventIds);
    if (eventError) throw eventError;

    const eventMap = new Map(
      (events ?? [])
        .filter((e) => !e.owner_user_id || e.owner_user_id === user.id)
        .map((event) => [event.id, planFacts(event)]),
    );
    const now = Date.now();
    const items = usablePreps
      .filter((p) => eventMap.has(p.event_id))
      .map((prep) => {
        const event = eventMap.get(prep.event_id)!;
        const clock = planTiming(event, now).clock;
        return { ...prep, event, clock };
      })
      .sort((a, b) => {
        // Current, upcoming, historical, then undated/withdrawn. A date-only
        // edition remains current through the end of its local final day.
        const group = (clock: typeof a.clock) =>
          !clock ? 3 : clock.end < now ? 2 : clock.start > now ? 1 : 0;
        const order = group(a.clock) - group(b.clock);
        if (order) return order;
        const delta = (a.clock?.start ?? 0) - (b.clock?.start ?? 0);
        return (
          (group(a.clock) === 1 ? delta : -delta) || a.id.localeCompare(b.id)
        );
      })
      .map(({ clock, ...row }) => row);

    return NextResponse.json({ items });
  } catch (error) {
    const out = alpha7ErrorResponse(error);
    return NextResponse.json({ error: out.message }, { status: out.status });
  }
}
