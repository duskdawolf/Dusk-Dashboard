"use client";
import type { Listing } from "@/app/api/donk-toss/directory/route";
import { ArrowRight, ChevronLeft } from "lucide-react";
import { timeZone } from "@/lib/deployments/presentation";
import { useSnapshot } from "./live";
import "./live.css";

const editionPath = (row: Listing) =>
  row.slug
    ? "/deployments/" + encodeURIComponent(row.slug)
    : "/donk-toss/editions/" + row.editionId;
const date = (value: string, zone?: string | null) =>
  new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
    timeZone: timeZone(zone),
  });

export function usePublicTournaments(edition?: string, link?: string) {
  const sample = useSnapshot<Listing[]>("/api/donk-toss/directory", 15000);
  if (sample.stale || sample.denied) return [];
  return sample.value?.filter(
    (r) =>
      (!edition || r.editionId === edition) && (!link || r.linkId === link),
  );
}

export function Archive({
  edition,
  link,
  embedded = false,
}: {
  edition?: string;
  link?: string;
  embedded?: boolean;
}) {
  const rows = usePublicTournaments(edition, link);
  if (!rows?.length) {
    if (embedded) return null;
    return (
      <div className="dt-archive">
        <a href="/donk-toss">← Donk Toss</a>
        <p>
          {rows
            ? "No published tournaments available."
            : "Checking tournament schedule…"}
        </p>
      </div>
    );
  }
  const first = rows[0];
  const groups = Array.from(new Set(rows.map((r) => r.linkId))).map((id) =>
    rows.filter((r) => r.linkId === id),
  );
  return (
    <section className="dt-archive">
      <div className="dt-archive-hero">
        {(link || edition) && (
          <a href="/donk-toss">
            <ChevronLeft className="inline" /> Furry Donk Toss · All editions
          </a>
        )}
        <h2>
          {link
            ? first.edition
            : edition
              ? "Furry Donk Toss"
              : "Tournament archive"}
        </h2>
        {link && (
          <a href={editionPath(first)}>
            Return to {first.edition} <ArrowRight className="inline" />
          </a>
        )}
        {edition && (
          <a href={"/donk-toss/deployments/" + first.linkId}>
            View tournament deployment <ArrowRight className="inline" />
          </a>
        )}
      </div>
      {(["live", "upcoming", "completed"] as const).map((status) => {
        const selected = groups.filter((group) =>
          group.some((r) => r.status === status),
        );
        if (!selected.length) return null;
        if (status === "upcoming") selected.reverse();
        return (
          <div key={status}>
            <div className="eyebrow mt-6">{status}</div>
            {selected.map((group) => {
              const row = group[0];
              const ordered = group.filter((r) => r.status === status);
              if (status === "completed") ordered.reverse();
              return (
                <article key={row.linkId} className="dt-archive-card">
                  {!link && !edition && (
                    <h3>
                      <a href={"/donk-toss/deployments/" + row.linkId}>
                        {row.edition} <ArrowRight className="inline" />
                      </a>
                    </h3>
                  )}
                  {ordered.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-4"
                    >
                      <div>
                        <h3>{r.title}</h3>
                        <p>
                          {date(r.start, r.timezone)}{r.room && " · " + r.room}{" "}
                          {r.signed
                            ? "· Signed results"
                            : status === "completed"
                              ? "· Provisional"
                              : ""}
                        </p>
                      </div>
                      <a className="dt-button" href={"/donk-toss/live/" + r.id}>
                        {status === "completed"
                          ? "Full results"
                          : "Live Center"}{" "}
                        <ArrowRight />
                      </a>
                    </div>
                  ))}
                  {!link && !edition && (
                    <a href={editionPath(row)}>Visit edition</a>
                  )}
                </article>
              );
            })}
          </div>
        );
      })}
    </section>
  );
}
