import Link from "next/link";
import {
  CalendarDays,
  ChevronRight,
  Compass,
  ImageIcon,
  Radio,
  Search,
  Trophy,
} from "lucide-react";
import { ChaosCopilot } from "@/components/ChaosCopilot";
import { CopilotUsageCard } from "@/components/CopilotUsageCard";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { requireDashboardUser } from "@/lib/auth";

export const metadata = { title: "Dusk Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireDashboardUser();
  const db = createAdminSupabaseClient();
  const own = "owner_user_id.eq." + user.id + ",owner_user_id.is.null";
  const [events, preps, media, posts] = await Promise.all([
    db
      .from("events")
      .select("id,title,start_at,end_at,location", { count: "exact" })
      .or(own)
      .order("start_at"),
    db
      .from("con_preps")
      .select("id,event_id,readiness_score,status", { count: "exact" })
      .or(own),
    db.from("media").select("id", { count: "exact", head: true }),
    db.from("posts").select("id", { count: "exact", head: true }),
  ]);
  const upcoming = events.data?.find(
    (e) =>
      new Date(e.end_at || e.start_at).valueOf() >= Date.now() &&
      preps.data?.some((p) => p.event_id === e.id && p.status !== "complete"),
  );
  const prep = preps.data?.find((p) => p.event_id === upcoming?.id);
  const modules = [
    ["con-prep", "Deployment Ops", Compass, preps.count],
    ["events", "Events", CalendarDays, events.count],
    ["donk-toss", "Donk Toss Live", Trophy, null],
    ["posts", "Social Ops", Radio, posts.count],
    ["media", "Media", ImageIcon, media.count],
  ] as const;
  return (
    <section className="ops-grid">
      <div className="grid min-w-0 gap-5">
        <div>
          <p className="ops-label mb-1">Dusk Induskries</p>
          <h1>Overview</h1>
        </div>
        {upcoming && prep && (
          <Link
            className="ops-rows grid gap-3 p-5"
            href={"/dashboard/con-prep?prep=" + prep.id}
          >
            <div className="flex items-center justify-between text-dusk-aqua">
              <span className="font-semibold">Next deployment</span>
              <ChevronRight size={20} />
            </div>
            <div>
              <h2 className="ops-section">{upcoming.title}</h2>
              <p className="ops-small">
                {new Date(upcoming.start_at).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  timeZone: "UTC",
                })}
                {upcoming.location && " · " + upcoming.location}
              </p>
            </div>
            <div className="ops-progress">
              <div style={{ width: (prep.readiness_score ?? 0) + "%" }} />
            </div>
            <div className="ops-small capitalize">
              {prep.status} · {prep.readiness_score ?? 0}% ready
            </div>
          </Link>
        )}
        <Link href="/dashboard/con-prep?add=1" className="ops-main">
          <Search size={20} />
          Find a convention
        </Link>
        <div className="ops-rows">
          {modules.map(([path, title, Icon, count]) => (
            <Link className="ops-row" key={path} href={"/dashboard/" + path}>
              <Icon />
              <strong className="flex-1">{title}</strong>
              <span className="ops-small">{count}</span>
              <ChevronRight />
            </Link>
          ))}
        </div>
      </div>
      <div className="grid min-w-0 gap-4">
        <ChaosCopilot contextType="global" />
        <details>
          <summary className="py-3 font-semibold text-dusk-aqua">
            Copilot usage
          </summary>
          <CopilotUsageCard />
        </details>
      </div>
    </section>
  );
}
