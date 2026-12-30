import Link from "next/link";
import type { DeploymentArchiveMode } from "@/lib/deployment-archive";

export function DeploymentTabs({ mode, tag }: { mode: DeploymentArchiveMode; tag: string }) {
  const filter = tag ? "?tag=" + encodeURIComponent(tag) : "";
  return (
    <nav className="tour-tabs" aria-label="Deployments">
      <Link
        href={"/deployments/future" + filter}
        aria-current={mode === "future" ? "page" : undefined}
      >
        Upcoming
      </Link>
      <Link href={"/deployments/past" + filter} aria-current={mode === "past" ? "page" : undefined}>
        Past
      </Link>
    </nav>
  );
}
