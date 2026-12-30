import Link from "next/link";
import { ArrowUpRight, CalendarDays, History } from "lucide-react";
import type { PublicDeployment } from "@/lib/deployments/public";
import { Countdown } from "./deployments/Countdown";

export function EventCard({ stop, first }: { stop: PublicDeployment; first: boolean }) {
  const { title, href, location, past, timing } = stop;
  return (
    <Link href={href} className="tour-row">
      <span className="tour-icon" aria-hidden>
        {past ? <History /> : <CalendarDays />}
      </span>
      <span className="tour-row-copy">
        <strong>{title}</strong>
        <span>{[timing.label, location].filter(Boolean).join(" · ")}</span>
      </span>
      {first && !past && timing.clock && (
        <span className="tour-count">
          <Countdown clock={timing.clock} />
        </span>
      )}
      <ArrowUpRight className="tour-arrow" aria-hidden />
    </Link>
  );
}
