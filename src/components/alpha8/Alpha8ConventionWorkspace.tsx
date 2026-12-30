"use client";

import Link from "next/link";
import { QuickEntry } from "@/components/deployments/QuickEntry";
import { ConfirmationCode } from "@/components/deployments/ConfirmationCode";
import { venueMap, when } from "@/lib/deployments/presentation";
import { DonkTossAction } from "@/components/donk-toss/DonkTossAction";
import { DirectoryFreshnessButton } from "@/components/convention-directory/DirectoryFreshnessButton";
import { ConventionInformation } from "@/components/convention-directory/ConventionInformation";
import {
  safePublicUrl,
  type PublicEdition,
} from "@/lib/convention-directory/model";
import { useSearchParams } from "next/navigation";
import {
  CalendarDays,
  CalendarRange,
  Check,
  Globe,
  Luggage,
  MapPin,
  Pencil,
  Plus,
  Radio,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { Alpha8ChaosCard } from "./Alpha8ChaosCard";
import { Alpha8NextStopCard } from "./Alpha8NextStopCard";
import { Alpha8AddDeploymentSheet } from "./Alpha8AddDeploymentSheet";
import {
  Alpha8WorkspaceEditor,
  type EditorMode,
} from "./Alpha8WorkspaceEditor";
import { DisclosureCard } from "./DisclosureCard";
import { Alpha9SubEventsCard } from "@/components/alpha9/Alpha9SubEventsCard";
import { Alpha31WhereToFindDuskCard } from "@/components/alpha31/Alpha31WhereToFindDuskCard";

type Option = {
  id: string;
  event_id: string;
  status: string;
  event: {
    id: string;
    title: string;
    start_at: string;
    end_at?: string | null;
    location: string | null;
    state_code?: string | null;
    convention_edition_id?: string | null;
  } | null;
};

type Summary = {
  convention?: PublicEdition | null;
  prep: any;
  event: any;
  packing: any[];
  tasks: any[];
  hotels: any[];
  travel: any[];
  registrations: any[];
  costs: any[];
  subEvents: any[];
  whereToFind: any;
  metrics: {
    packingTotal: number;
    packedCount: number;
    taskTotal: number;
    taskDoneCount: number;
    openTaskCount: number;
    nextTask: any | null;
    totalCostCents: number;
    paidCostCents: number;
    budgetedCostCents: number;
    unbudgetedCostCents: number;
    subEventCount: number;
    publicSubEventCount: number;
    readinessScore: number;
    taskReadinessScore: number;
    budgetReadinessScore: number;
    packingReadinessScore: number;
  };
};

type EditorState = {
  mode: EditorMode;
  record?: any | null;
} | null;

function money(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format((cents || 0) / 100);
}

function niceDate(value?: string | null) {
  if (!value) return "TBA";
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function jumpTo(id: string) {
  const section = document.getElementById(id);
  if (!(section instanceof HTMLDetailsElement)) return;
  section.open = true;
  section.querySelector("summary")?.focus({ preventScroll: true });
  section.scrollIntoView({ block: "start" });
}

function completedTask(status: unknown) {
  return ["done", "skipped", "complete", "completed"].includes(
    String(status ?? "").toLowerCase(),
  );
}

function EditButton(props: {
  label?: string;
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={
        props.primary
          ? "rounded-xl bg-cyan-300 px-3 py-2 text-xs font-black text-slate-950"
          : "rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-black text-slate-200"
      }
    >
      {props.label ?? "Edit"}
    </button>
  );
}

export function Alpha8ConventionWorkspace() {
  const [options, setOptions] = useState<Option[]>([]);
  const [selected, setSelected] = useState("");
  const [loaded, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<EditorState>(null);
  const [addDeployment, setAddDeployment] = useState(false);

  const search = useSearchParams();
  const requested = search.get("prep");
  const summary = loaded?.prep?.id === selected ? loaded : null;
  const sequence = useRef(0);
  const [saving, setSaving] = useState(false);
  const [remaining, setRemaining] = useState(false);
  const [notice, setNotice] = useState("");
  const currentOption = useMemo(
    () => options.find((option) => option.id === selected) ?? null,
    [options, selected],
  );

  const loadOptions = useCallback(async (forceSelect?: string) => {
    const res = await fetch("/api/alpha7/con-preps", { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ?? "Could not load deployments");
    const items = json.items ?? [];
    setOptions(items);
    setLoading(false);
    const fromUrl = new URL(window.location.href).searchParams.get("prep");
    setSelected(
      (old) =>
        [forceSelect, fromUrl, old].find(
          (id) => id && items.some((o: Option) => o.id === id),
        ) ||
        items[0]?.id ||
        "",
    );
  }, []);

  const loadSummary = useCallback(async (id: string) => {
    const version = ++sequence.current;
    setLoading(true);
    const res = await fetch(`/api/alpha8/con-preps/${id}/summary`, {
      cache: "no-store",
    });
    const json = await res.json();
    if (version !== sequence.current) return;
    if (!res.ok) {
      throw new Error(json.error ?? "Could not load deployment workspace");
    }
    setSummary(json);
    setLoading(false);
  }, []);

  const refresh = useCallback(async () => {
    if (!selected) return;
    try {
      await Promise.all([loadOptions(), loadSummary(selected)]);
    } catch {
      setError(
        "Could not refresh your plan. Reload to see the latest changes.",
      );
      setLoading(false);
    }
  }, [loadOptions, loadSummary, selected]);

  useEffect(() => {
    loadOptions().catch((e) => {
      setError(e.message);
      setLoading(false);
    });
  }, [loadOptions]);

  useEffect(() => {
    if (search.get("add") === "1") {
      setAddDeployment(true);
      const url = new URL(window.location.href);
      url.searchParams.delete("add");
      window.history.replaceState(null, "", url);
    }
    if (requested && options.some((o) => o.id === requested))
      setSelected(requested);
  }, [search, requested, options]);

  function choose(id: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("prep", id);
    url.searchParams.delete("add");
    window.history.replaceState(null, "", url);
    setSelected(id);
    setEditor(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  useEffect(() => {
    if (!selected) return;
    setError("");
    setNotice("");
    setRemaining(false);
    let live = true;
    loadSummary(selected).catch((e) => {
      if (live) {
        setError(e.message);
        setLoading(false);
      }
    });
    return () => {
      live = false;
      sequence.current++;
    };
  }, [selected, loadSummary]);

  async function patchQuick(
    resource: string,
    recordId: string | null,
    values: Record<string, unknown>,
  ) {
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/alpha8/con-preps/${selected}/records`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ resource, recordId, values }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not save change.");
      await loadSummary(selected);
      setNotice("Saved");
    } finally {
      setLoading(false);
      setSaving(false);
    }
  }
  const finder = addDeployment ? (
    <Alpha8AddDeploymentSheet
      onClose={() => setAddDeployment(false)}
      onCreated={async (id) => {
        await loadOptions(id);
        choose(id);
      }}
    />
  ) : null;
  const find = (
    <button
      type="button"
      className="ops-main"
      onClick={() => setAddDeployment(true)}
    >
      <Search size={18} />
      Find a convention
    </button>
  );
  const editionId = currentOption?.event?.convention_edition_id;
  if (!currentOption)
    return (
      <section className="grid gap-5">
        <h1>Deployment Ops</h1>
        <p role="status" className="ops-small">
          {error ||
            (loading ? "Loading plans…" : "No personal deployments yet.")}
        </p>
        {find}
        {error && (
          <button className="ops-quiet" onClick={() => location.reload()}>
            Retry
          </button>
        )}
        {finder}
      </section>
    );

  const event = summary?.event ?? currentOption.event;
  const official = summary?.convention;
  const map = venueMap(official);
  const schedule = safePublicUrl(official?.schedule_url);
  const dates = when(official || event || {}).label;
  const prep = summary?.prep;
  const metrics = summary?.metrics;
  const readiness = Number(prep?.readiness_score ?? 0);
  const hotel = summary?.hotels?.[0] ?? null;
  const badge = summary?.registrations?.[0] ?? null;
  const packingSummary = metrics
    ? `${metrics.packedCount}/${metrics.packingTotal} packed`
    : "Loading packing…";
  const tasksSummary = metrics
    ? `${metrics.openTaskCount} open${
        metrics.nextTask?.due_at
          ? ` · next ${niceDate(metrics.nextTask.due_at)}`
          : ""
      }`
    : "Loading tasks…";
  const travelSummary = hotel
    ? `${hotel.hotel_name}${
        hotel.checkin_at ? ` · ${niceDate(hotel.checkin_at)}` : ""
      }${badge ? ` · badge ${badge.status}` : ""}`
    : `${summary?.travel?.length ?? 0} travel · ${
        summary?.hotels?.length ?? 0
      } hotel`;

  const eventTags =
    Array.isArray(event?.tags) && event.tags.length
      ? event.tags
      : String(event?.tag ?? "")
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean);

  return (
    <section className="grid min-w-0 gap-4">
      <header className="grid min-w-0 gap-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="!text-xl">Deployment Ops</h1>
          <button
            type="button"
            className="ops-quiet !px-3"
            onClick={() => setAddDeployment(true)}
          >
            <Plus size={18} />
            Add<span className="hidden sm:inline"> deployment</span>
          </button>
        </div>
        <div className="ops-rows grid gap-3 p-4 sm:p-5">
          <select
            aria-label="Switch deployment"
            className="w-full min-w-0 truncate bg-transparent !text-xl font-bold tracking-tight text-white md:text-2xl"
            disabled={saving}
            value={selected}
            onChange={(e) => choose(e.target.value)}
          >
            {options.map((o) => (
              <option
                key={o.id}
                className="bg-slate-900 text-base"
                value={o.id}
              >
                {o.event?.title || "Untitled deployment"}
                {o.event?.start_at &&
                !o.event.title.includes(o.event.start_at.slice(0, 4))
                  ? " · " + o.event.start_at.slice(0, 4)
                  : ""}
              </option>
            ))}
          </select>
          <p className="ops-small">
            {dates}
            {official?.location || event?.location
              ? " · " + (official?.location || event?.location)
              : ""}
          </p>
          {metrics && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
                <span className="capitalize">
                  {prep?.status?.replaceAll("_", " ")} ·{" "}
                  {event?.published ? "Published" : "Private"}
                </span>
                <strong className="text-dusk-aqua">{readiness}% ready</strong>
              </div>
              <div className="ops-progress">
                <div style={{ width: readiness + "%" }} />
              </div>
            </>
          )}
          {summary && (
            <nav aria-label="Convention shortcuts" className="plan-shortcuts">
              <button
                type="button"
                aria-label="Travel & badge"
                onClick={() => jumpTo("travel")}
              >
                <Luggage aria-hidden />
                Travel
              </button>
              <button type="button" onClick={() => jumpTo("schedule")}>
                <CalendarDays aria-hidden />
                My schedule
              </button>
              {map && (
                <a href={map} target="_blank" rel="noreferrer">
                  <MapPin aria-hidden />
                  Venue map
                </a>
              )}
              {schedule && (
                <a href={schedule} target="_blank" rel="noreferrer">
                  <CalendarRange aria-hidden />
                  Con schedule
                </a>
              )}
            </nav>
          )}
        </div>
        {summary && (
          <QuickEntry
            key={selected}
            prep={selected}
            title={event.title}
            tasks={summary.tasks}
            workspace={{ hotels: official?.hotels, refresh }}
          />
        )}
        {summary && (
          <div className="plan-actions">
            <button
              type="button"
              onClick={() => setEditor({ mode: "event", record: event })}
            >
              <Pencil aria-hidden />
              Edit plan
            </button>
            <Link
              href={"/dashboard/posts?eventId=" + summary.event.id + "#compose"}
            >
              <Radio aria-hidden />
              Draft post
            </Link>
            {summary.event.published && summary.event.slug && (
              <Link
                aria-label="View public page"
                href={"/deployments/" + encodeURIComponent(summary.event.slug)}
              >
                <Globe aria-hidden />
                Public page
              </Link>
            )}
          </div>
        )}
        {editionId && <DonkTossAction key={editionId} editionId={editionId} />}
      </header>
      {error && (
        <div className="ops-alert" role="alert">
          {error}{" "}
          <button
            className="underline"
            onClick={() => {
              setError("");
              refresh().catch((e) => {
                setError(e.message);
                setLoading(false);
              });
            }}
          >
            Reload
          </button>
        </div>
      )}
      {summary && (
        <>
          {metrics?.taskDoneCount || metrics?.packedCount ? (
            <button
              className="ops-quiet justify-self-start"
              aria-pressed={remaining}
              onClick={() => setRemaining(!remaining)}
            >
              {remaining
                ? "Show completed tasks and packing"
                : "Hide completed tasks and packing"}
            </button>
          ) : null}
          <div className="ops-grid" key={selected}>
            <div className="grid min-w-0 gap-3">
              {(["task", "packing"] as const).map((kind) => {
                const isTask = kind === "task";
                const all = isTask ? summary.tasks : summary.packing;
                const items = remaining
                  ? all.filter((item) =>
                      isTask ? !completedTask(item.status) : !item.packed,
                    )
                  : all;
                return (
                  <DisclosureCard
                    key={kind}
                    title={isTask ? "Tasks" : "Packing"}
                    summary={isTask ? tasksSummary : packingSummary}
                    defaultOpen={isTask}
                  >
                    <div className="divide-y divide-white/10">
                      {items.map((item) => {
                        const complete = isTask
                          ? completedTask(item.status)
                          : item.packed;
                        const label = isTask ? item.title : item.label;
                        return (
                          <div
                            className="flex items-center gap-2"
                            key={item.id}
                          >
                            <button
                              type="button"
                              className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left"
                              disabled={saving}
                              aria-label={
                                isTask
                                  ? complete
                                    ? "Mark incomplete"
                                    : "Mark done"
                                  : complete
                                    ? "Mark unpacked"
                                    : "Mark packed"
                              }
                              aria-description={label}
                              aria-pressed={complete}
                              onClick={() =>
                                patchQuick(
                                  kind,
                                  item.id,
                                  isTask
                                    ? { status: complete ? "todo" : "done" }
                                    : { packed: !complete },
                                ).catch((e) => setError(e.message))
                              }
                            >
                              <span
                                className={
                                  complete
                                    ? "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-dusk-aqua text-slate-950"
                                    : "h-6 w-6 shrink-0 rounded-full border-2 border-slate-400"
                                }
                              >
                                {complete && <Check size={17} />}
                              </span>
                              <span className="min-w-0 break-words">
                                <span
                                  className={
                                    complete
                                      ? "text-slate-400 line-through"
                                      : "font-medium"
                                  }
                                >
                                  {label}
                                  {!isTask && item.quantity > 1
                                    ? " × " + item.quantity
                                    : ""}
                                </span>
                                {item.status === "skipped" ? (
                                  <span className="ops-small block">
                                    Skipped
                                  </span>
                                ) : (
                                  item.due_at && (
                                    <span className="ops-small block">
                                      Due {niceDate(item.due_at)}
                                    </span>
                                  )
                                )}
                              </span>
                            </button>
                            <EditButton
                              onClick={() =>
                                setEditor({ mode: kind, record: item })
                              }
                            />
                          </div>
                        );
                      })}
                      {!items.length && (
                        <p className="ops-small pb-2">
                          {all.length
                            ? "All done"
                            : isTask
                              ? "No tasks yet."
                              : "Nothing to pack yet."}
                        </p>
                      )}
                    </div>
                    {items.length > 4 && (
                      <button
                        className="ops-quiet mt-2 w-full"
                        onClick={() => setEditor({ mode: kind })}
                      >
                        {isTask ? "+ Add Task" : "+ Add Item"}
                      </button>
                    )}
                  </DisclosureCard>
                );
              })}
              <DisclosureCard
                title="Plan details"
                summary={
                  event?.suiting_mode?.replaceAll("_", " ") || "Overview"
                }
              >
                <div className="flex flex-wrap gap-2">
                  {eventTags.map((t: string) => (
                    <Link
                      key={t}
                      className="ops-quiet"
                      href={
                        "/dashboard/events?scope=all&tag=" +
                        encodeURIComponent(t)
                      }
                    >
                      {t}
                    </Link>
                  ))}
                  <Link href="/dashboard/events" className="ops-quiet">
                    Events
                  </Link>
                  <Link href="/dashboard/media" className="ops-quiet">
                    Media Library
                  </Link>
                  <a href="#alpha8-chaos" className="ops-quiet">
                    Ask Chaos
                  </a>
                  <a href="#alpha8-next-stop" className="ops-quiet">
                    Share card
                  </a>
                </div>
                {summary.convention ? (
                  <div className="mt-3 grid gap-2">
                    <ConventionInformation
                      compact
                      edition={summary.convention}
                    />
                    <DirectoryFreshnessButton
                      seriesId={summary.convention.series_id}
                      onRefreshed={refresh}
                    />
                  </div>
                ) : (
                  event?.event_type === "convention" && (
                    <p className="ops-small mt-3">Directory review pending.</p>
                  )
                )}
              </DisclosureCard>
              <DisclosureCard
                title="Readiness"
                summary={`${readiness}% ready · ${metrics?.openTaskCount ?? 0} open tasks`}
                actions={
                  <EditButton
                    onClick={() =>
                      setEditor({ mode: "readiness", record: prep })
                    }
                  />
                }
              >
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl bg-white/[0.035] p-4">
                    <div className="text-3xl font-black text-cyan-300">
                      {readiness}%
                    </div>
                    <div className="mt-1 text-xs text-slate-500">Ready</div>
                  </div>
                  <div className="rounded-2xl bg-white/[0.035] p-4">
                    <div className="text-3xl font-black text-white">
                      {metrics?.openTaskCount ?? "—"}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Open tasks
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white/[0.035] p-4">
                    <div className="text-lg font-black text-white">
                      {prep?.status ?? "planning"}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Deployment state
                    </div>
                  </div>
                </div>
              </DisclosureCard>

              <DisclosureCard
                id="travel"
                title="Travel, Hotel & Badge"
                summary={travelSummary}
                actions={
                  <>
                    <EditButton
                      label="+ Hotel"
                      onClick={() => setEditor({ mode: "hotel", record: null })}
                    />
                    <EditButton
                      label="+ Travel"
                      onClick={() =>
                        setEditor({ mode: "travel", record: null })
                      }
                    />
                    <EditButton
                      label="+ Badge"
                      onClick={() =>
                        setEditor({ mode: "registration", record: null })
                      }
                    />
                  </>
                }
              >
                <div className="grid gap-3">
                  {(summary?.hotels ?? []).map((row) => (
                    <div
                      key={row.id}
                      className="flex items-start gap-3 rounded-2xl bg-white/[0.03] p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-black uppercase tracking-[.16em] text-pink-300">
                          Hotel
                        </div>
                        <div className="mt-2 text-base font-black text-white">
                          {row.hotel_name}
                        </div>
                        <div className="mt-1 text-xs leading-5 text-slate-400">
                          {row.checkin_at
                            ? `${niceDate(row.checkin_at)} → ${niceDate(
                                row.checkout_at,
                              )}`
                            : "Dates not set"}
                          {row.cost_cents ? ` · ${money(row.cost_cents)}` : ""}
                        </div>
                        {venueMap({ venue_address: row.address }) && (
                          <a
                            className="ops-quiet mt-2 w-fit"
                            href={venueMap({ venue_address: row.address })}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Hotel map
                          </a>
                        )}
                        <ConfirmationCode code={row.confirmation_code} />
                      </div>
                      <EditButton
                        onClick={() =>
                          setEditor({ mode: "hotel", record: row })
                        }
                      />
                    </div>
                  ))}

                  {(summary?.registrations ?? []).map((row) => (
                    <div
                      key={row.id}
                      className="flex items-start gap-3 rounded-2xl bg-white/[0.03] p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-black uppercase tracking-[.16em] text-violet-300">
                          Badge
                        </div>
                        <div className="mt-2 text-base font-black text-white">
                          {row.badge_name}
                        </div>
                        <div className="mt-1 text-xs text-slate-400">
                          {row.status}
                          {row.cost_cents ? ` · ${money(row.cost_cents)}` : ""}
                        </div>
                        <ConfirmationCode code={row.confirmation_code} />
                      </div>
                      <EditButton
                        onClick={() =>
                          setEditor({ mode: "registration", record: row })
                        }
                      />
                    </div>
                  ))}

                  {(summary?.travel ?? []).map((segment) => (
                    <div
                      key={segment.id}
                      className="flex items-start gap-3 rounded-xl bg-white/[0.025] p-3 text-sm text-slate-300"
                    >
                      <div className="min-w-0 flex-1">
                        <strong className="text-white">{segment.kind}</strong>
                        {segment.provider ? ` · ${segment.provider}` : ""}
                        {segment.origin || segment.destination
                          ? ` · ${segment.origin ?? "?"} → ${
                              segment.destination ?? "?"
                            }`
                          : ""}
                        <ConfirmationCode code={segment.confirmation_code} />
                      </div>
                      <EditButton
                        onClick={() =>
                          setEditor({ mode: "travel", record: segment })
                        }
                      />
                    </div>
                  ))}

                  {!summary?.hotels?.length &&
                  !summary?.travel?.length &&
                  !summary?.registrations?.length ? (
                    <div className="text-sm text-slate-500">
                      No travel, hotel, or badge records yet.
                    </div>
                  ) : null}
                </div>
              </DisclosureCard>

              <DisclosureCard
                id="schedule"
                title="Schedule & Appearances"
                summary={`${summary?.subEvents?.length ?? 0} schedule items · ${metrics?.publicSubEventCount ?? 0} public appearances`}
              >
                <Alpha9SubEventsCard
                  conPrepId={selected}
                  eventSuitingMode={event?.suiting_mode ?? "not_suiting"}
                  subEvents={summary?.subEvents ?? []}
                  onChanged={refresh}
                />
              </DisclosureCard>

              <DisclosureCard
                title="Where to Find Dusk"
                summary={`${summary?.whereToFind?.publicLines?.length ?? 0} public details · also feeds Next Stop`}
              >
                <Alpha31WhereToFindDuskCard
                  conPrepId={selected}
                  eventId={event?.id}
                  whereToFind={summary?.whereToFind}
                  onChanged={refresh}
                />
              </DisclosureCard>

              <DisclosureCard
                title="Budget & Costs"
                summary={
                  metrics
                    ? `${money(metrics.budgetedCostCents)} budgeted · ${money(
                        metrics.paidCostCents,
                      )} paid · ${money(metrics.unbudgetedCostCents)} unbudgeted`
                    : "Loading costs…"
                }
                actions={
                  <EditButton
                    label="+ Add Budget Item"
                    primary
                    onClick={() => setEditor({ mode: "cost", record: null })}
                  />
                }
              >
                <div className="grid gap-2">
                  {(summary?.costs ?? []).map((cost) => (
                    <div
                      key={cost.id}
                      className="flex items-center gap-3 rounded-xl bg-white/[0.025] px-3 py-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white">
                          {cost.description || cost.vendor || cost.category}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {cost.category} · {cost.cost_status}
                        </div>
                      </div>
                      <div className="font-black text-amber-200">
                        {money(cost.amount_cents)}
                      </div>
                      <EditButton
                        onClick={() =>
                          setEditor({ mode: "cost", record: cost })
                        }
                      />
                    </div>
                  ))}
                  {!summary?.costs?.length ? (
                    <div className="text-sm text-slate-500">
                      No budget items yet. Use “Add Budget Item” to start a
                      plan.
                    </div>
                  ) : null}
                </div>
              </DisclosureCard>

              <DisclosureCard
                title="Event Notes & Programming"
                summary={
                  event?.appearance_mode || prep?.notes || "No notes added"
                }
                actions={
                  <EditButton
                    onClick={() => setEditor({ mode: "event", record: event })}
                  />
                }
              >
                <div className="grid gap-4 text-sm leading-6 text-slate-300">
                  {event?.appearance_mode ? (
                    <div>
                      <span className="font-black text-cyan-300">
                        Appearance:
                      </span>{" "}
                      {event.appearance_mode}
                    </div>
                  ) : null}
                  {prep?.notes ? (
                    <div>
                      <span className="font-black text-cyan-300">
                        Prep notes:
                      </span>
                      <div className="mt-1 whitespace-pre-wrap">
                        {prep.notes}
                      </div>
                    </div>
                  ) : null}
                </div>
              </DisclosureCard>
            </div>

            <aside className="grid min-w-0 gap-4">
              <div className="rounded-3xl border border-white/10 bg-[#0c1727] p-5">
                <Alpha8ChaosCard conPrepId={selected} onChanged={refresh} />
              </div>

              {event?.id ? (
                <div className="rounded-3xl border border-white/10 bg-[#0c1727] p-5">
                  <Alpha8NextStopCard eventId={event.id} />
                </div>
              ) : null}
            </aside>
          </div>
        </>
      )}
      <div className="sr-only" role="status">
        {notice}
      </div>
      {loading ? (
        <div className="fixed bottom-24 right-5 rounded-full border border-white/10 bg-[#07101b]/95 px-4 py-2 text-xs font-bold text-slate-300 shadow-2xl backdrop-blur">
          Updating workspace…
        </div>
      ) : null}

      {editor ? (
        <Alpha8WorkspaceEditor
          conPrepId={selected}
          mode={editor.mode}
          planTitle={event?.title}
          record={editor.record ?? null}
          tasks={summary?.tasks ?? []}
          convention={summary?.convention}
          hotels={summary?.convention?.hotels}
          onClose={() => setEditor(null)}
          onSaved={refresh}
        />
      ) : null}

      {finder}
    </section>
  );
}
