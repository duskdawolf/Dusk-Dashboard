import { QuickEntry } from "@/components/deployments/QuickEntry";
import { Countdown } from "@/components/deployments/Countdown";
import { TaskShortcut } from "@/components/deployments/TaskShortcut";
import { plannerAllowed } from "@/lib/deployments/activation";
import { nextTask } from "@/lib/deployments/next-task";
import {
  editionFields,
  planFacts,
  orderedPlans,
} from "@/lib/deployments/plan-facts";
import { timeZone } from "@/lib/deployments/presentation";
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
      .select(`id,title,start_at,end_at,location,${editionFields}`, {
        count: "exact",
      })
      .or(own)
      .order("start_at"),
    db
      .from("con_preps")
      .select("id,event_id,readiness_score,status", { count: "exact" })
      .or(own),
    db.from("media").select("id", { count: "exact", head: true }),
    db.from("posts").select("id", { count: "exact", head: true }),
  ]);
  const plans = (events.data ?? []).flatMap((event) => {
    const prep = preps.data?.find((p) => p.event_id === event.id);
    return prep ? [{ ...prep, event: planFacts(event) }] : [];
  });
  const next = orderedPlans(plans).find((row) => row.rank < 2);
  const prep = next?.plan;
  const upcoming = prep?.event;
  const place = upcoming?.location;
  const tasks =
    prep && plannerAllowed(user.email)
      ? await db
          .from("prep_tasks")
          .select("id,title,status,parent_task_id,required,due_at,sort_order")
          .eq("con_prep_id", prep.id)
      : null;
  const task = nextTask(tasks?.data ?? []);
  const due = task?.due_at
    ? new Date(task.due_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: timeZone(upcoming?.timezone || "America/New_York"),
      })
    : "";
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
        {next?.timing.clock && upcoming && prep && (
          <section className="ops-rows">
            <Link
              className="grid gap-2 p-4"
              href={"/dashboard/con-prep?prep=" + prep.id}
            >
              <div className="flex flex-wrap items-center justify-between gap-1 text-dusk-aqua">
                <span className="font-semibold">Next deployment</span>
                <span className="flex items-center gap-1 font-bold">
                  <Countdown clock={next.timing.clock} />
                  <ChevronRight size={18} />
                </span>
              </div>
              <div>
                <h2 className="ops-section">{upcoming.title}</h2>
                <p className="ops-small text-pretty">
                  {next.timing.label}
                  {place && " · " + place}
                </p>
              </div>
              <div className="ops-progress">
                <div style={{ width: (prep.readiness_score ?? 0) + "%" }} />
              </div>
              <span className="ops-small first-letter:uppercase">
                {prep.status?.replaceAll("_", " ")} ·{" "}
                {prep.readiness_score ?? 0}% ready
              </span>
            </Link>
            {tasks?.data && (
              <QuickEntry
                key={"add-" + prep.id}
                prep={prep.id}
                title={upcoming.title}
                tasks={tasks.data.map(({ id, title }) => ({ id, title }))}
              />
            )}
            <TaskShortcut
              key={prep.id}
              prep={prep.id}
              task={
                task
                  ? {
                      id: task.id,
                      title: task.title,
                      due: due
                        ? (Date.parse(task.due_at!) < Date.now()
                            ? "Overdue since "
                            : "Due ") + due
                        : "",
                    }
                  : null
              }
            />
          </section>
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
