import { NextResponse } from "next/server";
import { requirePlanner, isPastEdition } from "@/lib/deployments/activation";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { alpha7ErrorResponse } from "@/lib/alpha7/auth";

// The operational finder may show tentative occurrences. Public routes and
// tournament initialization continue using the verified-only projection.
export async function GET() {
  try {
    const user = await requirePlanner();
    const db = createAdminSupabaseClient();
    const editions = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await db
        .from("convention_editions")
        .select(
          "id,series_id,edition_key,name,edition_year,start_at,end_at,location,timezone,date_precision,status,verification_status,convention_series!inner(name,slug,auto_refresh),convention_catalog(abbreviation)",
        )
        .order("id")
        .range(offset, offset + 499);
      if (error) throw error;
      editions.push(...data);
      if (data.length < 500) break;
    }
    const { data: preps, error } = await db
      .from("con_preps")
      .select(
        "id,owner_user_id,events!inner(owner_user_id,convention_edition_id)",
      )
      .or("owner_user_id.eq." + user.id + ",owner_user_id.is.null");
    if (error) throw error;
    const own = new Map<string, string>();
    for (const p of preps) {
      const e = Array.isArray(p.events) ? p.events[0] : p.events;
      if (
        e?.convention_edition_id &&
        (!e.owner_user_id || e.owner_user_id === user.id)
      )
        own.set(e.convention_edition_id, p.id);
    }
    return NextResponse.json(
      {
        userId: user.id,
        admin: user.role === "admin",
        items: editions.map(
          ({ convention_series, convention_catalog, ...e }) => {
            const s = Array.isArray(convention_series)
              ? convention_series[0]
              : convention_series;
            const c = Array.isArray(convention_catalog)
              ? convention_catalog[0]
              : convention_catalog;
            return {
              ...e,
              series: s.name,
              slug: s.slug,
              abbreviation: c?.abbreviation || "",
              refresh: s.auto_refresh,
              prep: own.get(e.id),
              past: isPastEdition(e),
            };
          },
        ),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    const out = alpha7ErrorResponse(e);
    return NextResponse.json(
      {
        error:
          out.status === 500
            ? "Could not load the Directory. Try again."
            : out.message,
      },
      { status: out.status },
    );
  }
}
