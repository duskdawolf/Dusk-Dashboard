"use client";

import { useEffect, useRef, useState } from "react";
import type { SessionRules } from "@/lib/donk-toss/scoring";
import type { Snapshot } from "@/lib/donk-toss/tournament";
import { TournamentShortcuts } from "@/components/donk-toss/TournamentShortcuts";
import { controlPath, type Edition, type TournamentLink } from "@/lib/donk-toss/schedule";
import { when, localTime, timeZone } from "@/lib/deployments/presentation";
import { DrawEditor } from "./DrawEditor";
import { MatchDesk } from "./MatchDesk";

type Session = { id: string; title: string; status: string; submission: string };
type Publication = {
  project: { published: boolean };
  edition: Edition;
  links: {
    id: string;
    sessions: TournamentLink["sessions"];
    visibility: "private" | "unlisted" | "public";
  }[];
};
type Catalog = {
  active: TournamentLink[];
  canSetVisibility: boolean;
  publicEnabled: boolean;
  project: { id: string; name: string } | null;
  editions: Edition[];
};
export type Workspace = Omit<Snapshot, "actions"> & {
  started: boolean;
  operatorId: string;
  canAssign: boolean;
  controls: { matchId: string; assignment: string; undo?: string }[];
};
const endpoint = "/api/admin/donk-toss";
const projects = "/api/admin/projects";

async function request<T>(url: string, body?: object): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Refresh before continuing.");
  return result;
}
const sessions = (link: string) => request<Session[]>(endpoint + "?linkId=" + link);
const load = (id: string) => request<Workspace>(endpoint + "?sessionId=" + id);

export function TournamentControl({ defaults }: { defaults: SessionRules["stages"] }) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [active, setActive] = useState<TournamentLink[]>([]);
  const [edition, setEdition] = useState("");
  const [parent, setParent] = useState<Publication>();
  const [link, setLink] = useState("");
  const [list, setList] = useState<Session[]>([]);
  const [selected, select] = useState("");
  const [current, setCurrent] = useState<Workspace | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [stale, setStale] = useState(false);
  const generation = useRef(0);
  const t = current?.tournament;
  const setup = t?.preview;
  const listed = parent?.links[0]?.visibility === "public";
  async function run(callback: () => Promise<void>) {
    generation.current++;
    setBusy(true);
    setMessage("");
    try {
      await callback();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request failed. Refresh to verify.");
    } finally {
      setBusy(false);
    }
  }

  async function open(owner: string, id = "") {
    const [rows, workspace, publication] = await Promise.all([
      sessions(owner),
      id ? load(id) : null,
      request<Publication>(projects + "?linkId=" + owner),
    ]);
    if (publication.links[0]?.id !== owner) throw new Error("Refresh project access.");
    if (workspace && workspace.session.project_deployment_id !== owner)
      throw new Error("Session belongs to another edition.");
    setLink(owner);
    setParent(publication);
    setList(rows);
    select(id);
    setCurrent(workspace);
    setStale(false);
    history.replaceState(null, "", controlPath(owner, id));
  }
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    void run(async () => {
      const owner = params.get("linkId");
      const preferred = owner ? null : params.get("editionId");
      const initial = await request<Catalog>(
        preferred
          ? endpoint + "?editionId=" + encodeURIComponent(preferred)
          : owner
            ? endpoint + "?search="
            : endpoint,
      );
      setCatalog(initial);
      setActive(initial.active);
      if (preferred && initial.editions.some((row) => row.id === preferred)) setEdition(preferred);
      if (owner) await open(owner, params.get("sessionId") ?? "");
      else if (preferred && initial.active.length) await open(initial.active[0].id);
    });
  }, []);

  useEffect(() => {
    if (!t?.draw_id || t.preview || t.signed_at || busy) return;
    let active = true;
    let loading = false;
    const version = generation.current;
    async function refresh() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const fresh = await load(selected);
        if (active && generation.current === version) {
          setCurrent(fresh);
          setStale(false);
        }
      } catch {
        if (active && generation.current === version) setStale(true);
      } finally {
        loading = false;
      }
    }
    const timer = setInterval(refresh, 8000);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [selected, t?.draw_id, t?.signed_at, t?.preview, busy]);

  const send = (command: object) =>
    void run(async () => {
      await request(endpoint, { sessionId: selected, seq: t?.seq ?? 0, command });
      await open(link, selected);
    });
  const courtAction = (payload: object) =>
    void run(async () => {
      await request("/api/donk-toss/court", payload);
      await open(link, selected);
    });
  const projectAction = (body: object) =>
    void run(async () => {
      await request(projects, body);
      await open(link, selected);
    });

  return (
    <section className="space-y-5">
      <header>
        <div className="eyebrow">Master Control · Special Projects</div>
        <h2 className="text-3xl font-black">Furry Donk Toss Live</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {catalog?.publicEnabled && (
            <a href="/donk-toss/preview" className="button-secondary">
              Try synthetic preview
            </a>
          )}
          <a href="/donk-toss/referee" className="button-secondary">
            Referee remote
          </a>
        </div>
      </header>
      {message && (
        <p role="alert" className="sticky top-2 z-10 rounded-xl bg-rose-950 p-4">
          {message}
        </p>
      )}
      {stale && (
        <p role="alert">
          Connection interrupted. Showing the last confirmed state. Refresh before making changes.
        </p>
      )}
      <fieldset disabled={busy} className="min-w-0 space-y-5 disabled:opacity-70">
        {!link && active.length > 0 && (
          <div className="grid gap-3 md:grid-cols-2">
            {active.map((row) => (
              <TournamentShortcuts key={row.id} link={row} />
            ))}
          </div>
        )}
        <details className="panel" open={!link && active.length === 0}>
          <summary className="cursor-pointer font-black">
            {link || active.length ? "Choose another edition" : "Choose an edition"}
          </summary>
          <form
            className="my-4 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const search = String(new FormData(e.currentTarget).get("search"));
              void run(async () => {
                setCatalog(await request<Catalog>(endpoint + "?search=" + encodeURIComponent(search)));
                setEdition("");
              });
            }}
          >
            <input
              className="form-input max-w-sm"
              name="search"
              aria-label="Search directory"
              placeholder="Convention, event or year"
            />
            <button className="button-secondary">Search directory</button>
          </form>
          <form
            className="grid items-end gap-4 md:grid-cols-[1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const projectId = catalog?.project?.id;
              if (!projectId) return;
              const editionId = String(form.get("edition"));
              void run(async () => {
                const { links } = await request<{
                  links: { id: string; project_id: string; active: boolean }[];
                }>(projects + "?editionId=" + editionId);
                const existing = links.find((l) => l.project_id === projectId && l.active);
                const owner =
                  existing ??
                  (await request<{ id: string }>(projects, { action: "activate", projectId, editionId }));
                await open(owner.id);
              });
            }}
          >
            <label className="form-label">
              Official edition
              <select
                className="form-input"
                name="edition"
                required
                value={edition}
                onChange={(e) => setEdition(e.target.value)}
              >
                <option disabled value="">
                  Choose an edition
                </option>
                {catalog?.editions.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} · {when(e).label}
                  </option>
                ))}
              </select>
            </label>
            {catalog && !catalog.project && (
              <div className="space-y-2">
                {catalog.canSetVisibility ? (
                  <>
                    <p>Set up the permanent project once. It stays private and creates no tournaments.</p>
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() =>
                        run(async () => {
                          await request(projects, {
                            action: "createProject",
                            slug: "donk-toss",
                            name: "Furry Donk Toss",
                          });
                          setCatalog(
                            await request<Catalog>(edition ? endpoint + "?editionId=" + edition : endpoint),
                          );
                        })
                      }
                    >
                      Create private Furry Donk Toss project
                    </button>
                  </>
                ) : (
                  <p>Ask an administrator to check the active project and your assignment.</p>
                )}
              </div>
            )}
            <button className="button-primary" disabled={!catalog?.project || !edition}>
              Open or activate project link
            </button>
          </form>
        </details>
        {link && (
          <div className="panel space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xl font-black">
                {parent?.edition.name}
                {parent && <span className="ops-small block font-normal">{when(parent.edition).label}</span>}
              </h3>
              <button
                className="button-primary"
                onClick={() => {
                  select(crypto.randomUUID());
                  setCurrent(null);
                  setMessage("");
                  setStale(false);
                  history.replaceState(null, "", "?linkId=" + link);
                }}
              >
                New Tournament Deployment
              </button>
            </div>
            {parent && (
              <details className="space-y-2">
                <summary className="cursor-pointer py-3 text-slate-300">
                  Edition visibility ·{" "}
                  {parent.project.published ? parent.links[0].visibility : "project unpublished"}
                </summary>
                <p className="text-sm text-slate-300">
                  This link controls discovery for all sessions here. Each session still requires its own
                  schedule, audience and broadcast approval.
                </p>
                {catalog?.canSetVisibility && (
                  <button
                    className="button-secondary"
                    disabled={!listed && (!catalog.publicEnabled || !parent.project.published)}
                    onClick={() => {
                      if (
                        !confirm(
                          listed
                            ? "Hide this entire edition link, including any published results?"
                            : "Make this edition link public? This reveals all previously approved, eligible sessions and results for this edition.",
                        )
                      )
                        return;
                      void run(async () => {
                        await request(projects, {
                          action: "setVisibility",
                          linkId: link,
                          visibility: listed ? "private" : "public",
                        });
                        await open(link, current ? selected : "");
                      });
                    }}
                  >
                    {listed ? "Hide edition link" : "Publish edition link"}
                  </button>
                )}
              </details>
            )}
            <div className="flex flex-wrap gap-2">
              {list.map((row) => {
                const session = parent?.links[0].sessions.find((s) => s.id === row.id);
                return (
                  <button
                    key={row.id}
                    className="button-secondary max-w-full break-words text-left aria-pressed:border-dusk-aqua"
                    aria-pressed={selected === row.id}
                    onClick={() => void run(() => open(link, row.id))}
                  >
                    <span>
                      {row.title} · {row.submission === "draft" ? "Private draft" : row.status}
                      <span className="block font-normal ops-small">
                        {[
                          session?.starts_at && localTime(session.starts_at, parent?.edition.timezone),
                          session?.room,
                          session?.audience === "restricted" ? "Restricted" : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </button>
                );
              })}
              <button
                className="button-secondary"
                onClick={() => void run(() => open(link, current ? selected : ""))}
              >
                Refresh
              </button>
            </div>
          </div>
        )}
        {selected && (
          <fieldset disabled={stale} className="min-w-0 space-y-5">
            {parent && !current?.started && (
              <DrawEditor
                key={
                  selected +
                  timeZone(parent?.edition.timezone) +
                  (setup ? ("token" in setup ? setup.token : t?.seq) : (t?.draw_id ?? "new"))
                }
                edition={parent.edition}
                link={link}
                defaults={defaults}
                current={current}
                send={send}
              />
            )}
            {current && t?.draw_id && !t.preview && (
              <>
                <form
                  key={selected + t.venue_mode + t.hold_seconds}
                  className="panel space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fields = new FormData(e.currentTarget);
                    const mode = String(fields.get("mode"));
                    if (
                      mode !== "off" &&
                      !confirm(
                        "Enable this session on signed-in venue displays? Confirm the room audience is authorized.",
                      )
                    )
                      return;
                    void run(async () => {
                      await request("/api/donk-toss/venue", {
                        sessionId: selected,
                        seq: t.seq,
                        mode,
                        hold: Number(fields.get("hold")),
                      });
                      await open(link, selected);
                    });
                  }}
                >
                  <h3 className="text-xl font-bold">Venue display · {t.venue_mode ?? "off"}</h3>
                  <p>
                    Only signed-in operators assigned to this session can open the projector. Confirm the
                    audience and room before enabling it. Public coverage is separate.
                  </p>
                  <div className="flex flex-wrap gap-3 items-end">
                    <label className="form-label">
                      Display mode
                      <select className="form-input" name="mode" defaultValue={t.venue_mode ?? "off"}>
                        <option value="off">Off</option>
                        <option value="auto">Automatic arena</option>
                        <option value="standby">Standby</option>
                        <option value="bracket">Bracket</option>
                        <option value="championship">Championship focus</option>
                      </select>
                    </label>
                    <label className="form-label">
                      Winner hold (seconds)
                      <input
                        type="number"
                        min="3"
                        max="20"
                        required
                        name="hold"
                        className="form-input"
                        defaultValue={t.hold_seconds ?? 6}
                      />
                    </label>
                    <button className="button-primary">Apply mode</button>
                    <a
                      target="_blank"
                      rel="noopener"
                      className="button-secondary"
                      href={"/donk-toss/arena?sessionId=" + selected}
                    >
                      Open projector
                    </a>
                  </div>
                </form>
                <MatchDesk
                  zone={timeZone(parent?.edition.timezone)}
                  publicEnabled={!!catalog?.publicEnabled}
                  current={current}
                  send={send}
                  projectAction={projectAction}
                  courtAction={courtAction}
                />
              </>
            )}
          </fieldset>
        )}
      </fieldset>
    </section>
  );
}
