"use client";

import { ChevronRight, LockKeyhole } from "lucide-react";
import { localTime, when } from "@/lib/deployments/presentation";
import { controlPath, type TournamentLink } from "@/lib/donk-toss/schedule";

export function TournamentShortcuts({ link, compact = false }: { link: TournamentLink; compact?: boolean }) {
  const { edition, sessions } = link;
  return (
    <section className="ops-rows min-w-0 overflow-hidden" aria-label={edition.name + " tournaments"}>
      <a
        aria-label={compact ? "Manage Donk Toss" : undefined}
        href={controlPath(link.id)}
        className="ops-row gap-3 px-4 py-3"
      >
        <img src="/donk-toss/mark.svg" alt="" width={36} height={36} />
        <div className="min-w-0 flex-1">
          <strong className="block break-words text-dusk-aqua">
            {compact ? "Manage Donk Toss" : edition.name}
          </strong>
          {!compact && <span className="ops-small">{when(edition).label}</span>}
        </div>
        <ChevronRight aria-hidden />
      </a>
      {sessions.map((s) => {
        const details = [
          s.submission === "draft" ? "Private draft" : s.submission !== "accepted" ? s.submission : "",
          s.audience === "restricted" ? "Restricted" : "",
          s.starts_at && localTime(s.starts_at, edition.timezone),
          s.room,
        ].filter(Boolean);
        return (
          <a className="ops-row gap-3 px-4 py-3" key={s.id} href={controlPath(link.id, s.id)}>
            <div className="min-w-0 flex-1 break-words">
              <strong className="block">{s.title}</strong>
              {details.length > 0 && <span className="ops-small">{details.join(" · ")}</span>}
            </div>
            {s.visibility !== "public" && <LockKeyhole aria-label="Not listed" size={16} />}
            <ChevronRight aria-hidden />
          </a>
        );
      })}
    </section>
  );
}
