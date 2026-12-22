"use client";
import { ArrowRight } from "lucide-react";
import { usePublicTournaments } from "@/components/donk-toss/Archive";
import { localTime, publicText } from "@/lib/deployments/presentation";

export function EditionProjects({
  edition,
  zone,
  children,
}: {
  edition: string;
  zone: string;
  children: React.ReactNode;
}) {
  const rows = usePublicTournaments(edition);
  const first = rows?.[0];
  if (!first && !children) return null;
  return (
    <section>
      <h2>Special projects</h2>
      {children}
      {first && rows && (
        <article className="con-toss">
          <a
            className="con-toss-head"
            href={"/donk-toss/deployments/" + first.linkId}
          >
            <img src="/donk-toss/mark.svg" width={52} height={52} alt="" />
            <h3>Furry Donk Toss</h3>
            <ArrowRight aria-hidden />
          </a>
          {rows.map((row) => (
            <a
              className="con-match"
              key={row.id}
              href={"/donk-toss/live/" + row.id}
            >
              <div>
                <strong>{publicText(row.title) || "Tournament"}</strong>
                <span>
                  {[localTime(row.start, zone), publicText(row.room)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              <b>
                {row.status === "completed"
                  ? row.signed
                    ? "Final results"
                    : "Provisional results"
                  : row.status === "live"
                    ? "Watch live"
                    : "Tournament center"}{" "}
                <ArrowRight size={17} aria-hidden />
              </b>
            </a>
          ))}
          <a className="con-out" href="/donk-toss">
            All tournaments <ArrowRight size={16} aria-hidden />
          </a>
        </article>
      )}
    </section>
  );
}
