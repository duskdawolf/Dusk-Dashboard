"use client";
import { useEffect, useState } from "react";
import { when } from "@/lib/deployments/presentation";
import { legacyChoices, loadPending, syncPending } from "./PendingSelections";
import Link from "next/link";
import { Search, ExternalLink } from "lucide-react";
import { safePublicUrl } from "@/lib/convention-directory/model";

type Edition = {
  id: string;
  series_id: string;
  edition_key: string;
  name: string;
  series: string;
  slug: string;
  abbreviation: string;
  edition_year: number | null;
  start_at: string | null;
  end_at: string | null;
  date_precision: string;
  timezone: string | null;
  location: string | null;
  status: string;
  verification_status: string;
  refresh: boolean;
  past: boolean;
  prep?: string;
};
type Directory = { userId: string; admin: boolean; items: Edition[] };
type Proposal = {
  start_at: string;
  end_at: string;
  location?: string;
  event_theme?: string;
  official_url: string;
};
function normalized(s: string) {
  return s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
function dates(e: Edition) {
  return when(e).label || "Dates pending";
}
async function request(path: string, body?: object, signal?: AbortSignal) {
  const res = await fetch(path, {
    cache: "no-store",
    signal,
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const result = await res
    .json()
    .catch(() => ({ error: "The request was interrupted. Try again." }));
  if (!res.ok || result.error) throw new Error(result.error || "Try again.");
  return result;
}
const read = () => request("/api/deployments/editions") as Promise<Directory>;
export function EditionFinder({
  open,
  busy,
  setBusy,
}: {
  open: (id: string) => Promise<void>;
  busy: boolean;
  setBusy: (b: boolean) => void;
}) {
  const [data, setData] = useState<Directory>();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(18);
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState<string[]>([]);
  const [current, setCurrent] = useState<Edition>();
  const [proposal, setProposal] = useState<Proposal>();
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    read()
      .then(async (d) => {
        const ids = await loadPending(d.userId).catch(() => {
          if (live)
            setError(
              "Pending choices couldn’t sync. Existing device choices are safe. Reopen to retry.",
            );
          return legacyChoices(d.userId);
        });
        if (!live) return;
        setData(d);
        setWaiting(
          ids.filter((id) => !d.items.some((e) => e.id === id && e.prep)),
        );
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [reload]);
  async function pending(e: Edition, keep: boolean) {
    if (!data) return;
    const ids = await syncPending(data.userId, {
      action: "set",
      key: e.id,
      pending: keep,
    });
    setWaiting(
      ids.filter((id) => !data.items.some((row) => row.id === id && row.prep)),
    );
  }
  async function cancel(e: Edition) {
    setBusy(true);
    setError("");
    try {
      await pending(e, false);
    } catch {
      setError("Couldn’t cancel. Check your connection and retry.");
    } finally {
      setBusy(false);
    }
  }
  async function activate(e: Edition, selection = e) {
    const res = await request("/api/alpha8/deployments", {
      event_type: "convention",
      convention_edition_id: e.id,
    });
    if (
      waiting.includes(selection.id) ||
      selection.verification_status !== "official"
    )
      await pending(selection, false);
    await open(res.prep.id);
  }
  async function choose(e: Edition) {
    if (busy) return;
    setBusy(true);
    setError("");
    setCurrent(e);
    setProposal(undefined);
    try {
      if (e.prep) return await open(e.prep);
      if (
        e.id.startsWith("lookup:") &&
        data?.items.some(
          (item) =>
            item.series_id === e.series_id &&
            item.edition_year === e.edition_year,
        )
      ) {
        setQuery(e.series + " " + e.edition_year);
        throw new Error(
          "An edition is now available. Choose the exact edition below and cancel the old search.",
        );
      }
      if (e.verification_status === "official" && e.start_at)
        return await activate(e);
      await pending(e, true);
      if (e.refresh && !e.id.startsWith("lookup:")) {
        await request("/api/convention-directory", { seriesId: e.series_id });
        const updated = await read();
        setData(updated);
        const exact = updated.items.find((item) => item.id === e.id);
        if (
          exact?.verification_status === "official" &&
          exact.start_at &&
          exact.status === "scheduled" &&
          !exact.past
        )
          return await activate(exact, e);
      }
      if (
        !data?.admin ||
        !e.edition_year ||
        e.verification_status === "official"
      )
        throw new Error(
          "Official details are pending. Check the Directory before activating this edition.",
        );
      const { found } = await request("/api/alpha9/deployments/discover", {
        query: [e.series, e.name, e.edition_year, e.location]
          .filter(Boolean)
          .join(" · "),
      });
      const url = safePublicUrl(found?.official_url);
      const start = found?.start_at?.slice(0, 10),
        end = found?.end_at?.slice(0, 10);
      if (
        !url ||
        !start ||
        !end ||
        !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(end) ||
        Number(start.slice(0, 4)) !== e.edition_year ||
        start > end ||
        !Number.isFinite(Date.parse(start)) ||
        !Number.isFinite(Date.parse(end)) ||
        end < new Date().toISOString().slice(0, 10)
      ) {
        throw new Error(
          "No matching official dates found yet. You can retry later or check the Directory.",
        );
      }
      setProposal({
        start_at: start,
        end_at: end,
        location: found.location || undefined,
        event_theme: found.event_theme || undefined,
        official_url: url,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to open this plan.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function approve() {
    if (!proposal || !current || busy) return;
    setBusy(true);
    setError("");
    try {
      const updated = await read();
      const lookup = current.id.startsWith("lookup:");
      const e = lookup
        ? current
        : updated.items.find((item) => item.id === current.id);
      if (
        lookup &&
        updated.items.some(
          (row) =>
            row.series_id === current.series_id &&
            row.edition_year === current.edition_year,
        )
      ) {
        setData(updated);
        setProposal(undefined);
        throw new Error(
          "An edition is already available for that year. Choose it in the Directory.",
        );
      }
      if (
        !e ||
        e.name !== current.name ||
        e.location !== current.location ||
        e.status !== "scheduled" ||
        e.verification_status === "official" ||
        e.edition_key !== current.edition_key ||
        e.edition_year !== current.edition_year ||
        e.start_at !== current.start_at ||
        e.end_at !== current.end_at
      ) {
        setData(updated);
        setProposal(undefined);
        throw new Error(
          "This edition has changed. Review the latest Directory entry.",
        );
      }
      const source = proposal.official_url;
      await request("/api/admin/convention-directory", {
        action: "official_source",
        seriesId: e.series_id,
        url: source,
        kind: "website",
        confirmedOfficial: true,
      });
      const approved = await request("/api/admin/convention-directory", {
        action: "edition",
        seriesId: e.series_id,
        sourceUrl: source,
        confirmedOfficial: true,
        facts: {
          edition_key: lookup
            ? "discovery:" + proposal.start_at
            : e.edition_key,
          name: e.name,
          edition_year: e.edition_year,
          website_url: source,
          start_at: proposal.start_at + "T00:00:00Z",
          end_at: proposal.end_at + "T00:00:00Z",
          date_precision: "date_only",
          location: proposal.location,
          theme: proposal.event_theme,
        },
      });
      if (!approved.id || (!lookup && approved.id !== e.id))
        throw new Error(
          "Directory identity changed. Check the edition before continuing.",
        );
      setProposal(undefined);
      await activate({ ...e, id: approved.id }, e);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Check the source before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  const terms = normalized(query).split(" ");
  const rank = (e: Edition) =>
    waiting.includes(e.id)
      ? 0
      : e.prep
        ? 1
        : e.status !== "scheduled" || e.past
          ? 5
          : e.start_at
            ? 2
            : 3;
  function lookup(e: Edition, year: number): Edition {
    return {
      ...e,
      id: "lookup:" + e.series_id + ":" + year,
      edition_year: year,
      edition_key: "",
      name: e.series,
      status: "scheduled",
      start_at: null,
      end_at: null,
      location: null,
      verification_status: "needs_review",
      prep: undefined,
      past: false,
    };
  }
  const items = data?.items || [];
  const searches = waiting.flatMap((id) => {
    if (!id.startsWith("lookup:")) return [];
    const [, seriesId, year] = id.split(":");
    const row = items.find((e) => e.series_id === seriesId);
    return row ? [lookup(row, Number(year))] : [];
  });
  const matches = [...searches, ...items]
    .filter((e) => {
      const name = normalized(e.series),
        initials = name
          .split(" ")
          .map((w) => w[0])
          .join("");
      const hay = normalized(
        [
          e.name,
          e.series,
          e.slug,
          e.abbreviation,
          initials,
          e.edition_year,
          e.location,
        ].join(" "),
      );
      return terms.every((t) => hay.includes(t));
    })
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.start_at || "").localeCompare(b.start_at || "") ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    );
  // A missing year is a research request, never an automatic match or write.
  const requestedYear = Number(terms.find((t) => /^\d{4}$/.test(t)));
  const named = terms.filter((t) => t && t !== String(requestedYear));
  const series = new Map<string, Edition>();
  if (
    !matches.length &&
    data?.admin &&
    requestedYear >= new Date().getFullYear() &&
    requestedYear <= 2200 &&
    named.length
  ) {
    for (const e of data.items) {
      const initials = normalized(e.series)
        .split(" ")
        .map((w) => w[0])
        .join("");
      const hay = normalized(
        [e.series, e.slug, e.abbreviation, initials].join(" "),
      );
      if (named.every((term) => hay.includes(term))) series.set(e.series_id, e);
    }
  }
  return (
    <div className="grid min-w-0 gap-3">
      <label className="relative">
        <Search size={19} className="absolute top-3.5 left-3 text-slate-300" />
        <input
          type="search"
          className="ops-field !pl-10"
          placeholder="Name, abbreviation, city or year"
          aria-label="Find a convention"
          value={query}
          disabled={busy || !!proposal}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(18);
            setError("");
            setCurrent(undefined);
          }}
        />
      </label>
      {error && (
        <div role="alert" className="ops-alert">
          {error}
          {!data && (
            <button
              className="block underline"
              onClick={() => {
                setError("");
                setReload((x) => x + 1);
              }}
            >
              Retry
            </button>
          )}
        </div>
      )}
      {busy && (
        <p role="status" className="text-dusk-aqua">
          {proposal
            ? "Saving…"
            : current?.verification_status === "official"
              ? "Opening plan…"
              : "Checking official information…"}
        </p>
      )}
      {proposal && current ? (
        <div className="grid gap-3">
          <h3 className="ops-section">
            Verify {current.name} · {current.edition_year}
          </h3>
          <p>
            {when({ ...proposal, date_precision: "date_only" }).label}
            <br />
            {proposal.location}
            <br />
            {proposal.event_theme}
          </p>
          <a
            className="ops-quiet break-all"
            target="_blank"
            rel="noopener noreferrer"
            href={proposal.official_url}
          >
            Check {new URL(proposal.official_url).hostname}
            <ExternalLink size={18} />
          </a>
          <p className="ops-small">
            Compare these AI suggestions with the organizer’s website. Approval
            trusts this website for the series and makes the edition facts
            public. Your plan stays private.
          </p>
          <button disabled={busy} className="ops-main" onClick={approve}>
            I verified the source · Open plan
          </button>
          <button
            disabled={busy}
            className="ops-quiet"
            onClick={() => {
              setProposal(undefined);
              setCurrent(undefined);
            }}
          >
            Keep pending
          </button>
        </div>
      ) : (
        <>
          {data && (
            <p className="ops-small">
              Plans start private.{" "}
              {data.admin ? "Unverified dates use AI web search. " : ""}Pending
              choices sync to your account.
            </p>
          )}
          {!data && !error && <p role="status">Loading conventions…</p>}
          <div className="ops-rows">
            {matches.slice(0, limit).map((e) => {
              const held = waiting.includes(e.id);
              const disabled = !e.prep && (e.status !== "scheduled" || e.past);
              const title =
                e.name +
                (e.edition_year && !e.name.includes(String(e.edition_year))
                  ? " · " + e.edition_year
                  : "");
              const label = e.prep
                ? "Open"
                : disabled
                  ? e.past
                    ? "Past"
                    : e.status
                  : held
                    ? "Check"
                    : "Going";
              return (
                <div className="ops-row" key={e.id}>
                  <div className="min-w-0 flex-1">
                    <strong>{title}</strong>
                    <div className="ops-small">
                      {dates(e)}
                      {e.location ? " · " + e.location : ""}
                    </div>
                    {!disabled &&
                      !e.prep &&
                      (e.verification_status !== "official" || !e.start_at) && (
                        <span className="text-sm text-orange-200">
                          {held ? "Pending review" : "Needs review"}
                        </span>
                      )}
                    {held && (
                      <button
                        className="block text-sm text-dusk-aqua"
                        disabled={busy}
                        onClick={() => void cancel(e)}
                      >
                        Cancel request
                      </button>
                    )}
                  </div>
                  <button
                    disabled={busy || disabled}
                    aria-label={label + " · " + title}
                    className={e.prep || disabled ? "ops-quiet" : "ops-main"}
                    onClick={(event) => {
                      event.currentTarget
                        .closest(".ops-scroll")
                        ?.scrollTo(0, 0);
                      void choose(e);
                    }}
                  >
                    {label}
                  </button>
                </div>
              );
            })}
          </div>
          {matches.length > limit && (
            <button
              className="ops-quiet"
              onClick={() => setLimit((n) => n + 30)}
            >
              Show more
            </button>
          )}
          {[...series.values()].map((e) => (
            <button
              className="ops-quiet"
              key={e.series_id}
              disabled={busy}
              onClick={() => choose(lookup(e, requestedYear))}
            >
              Look up {e.series} · {requestedYear}
            </button>
          ))}
          {data && !matches.length && !series.size && (
            <p className="ops-small">
              No matching edition yet. Try a different year or search by name.
            </p>
          )}
          {data?.admin && (
            <Link
              href="/dashboard/convention-directory"
              className="py-3 text-center text-dusk-aqua"
            >
              Manage Directory
            </Link>
          )}
        </>
      )}
    </div>
  );
}
