import Link from "next/link";
import { X } from "lucide-react";
import { DeploymentArchiveCard } from "./DeploymentArchiveCard";
import { DeploymentTabs } from "./DeploymentTabs";
import { getDeploymentArchive, type DeploymentArchiveMode } from "@/lib/deployment-archive";

export async function DeploymentArchivePage({
  mode,
  tag,
}: {
  mode: DeploymentArchiveMode;
  tag: string;
}) {
  const items = await getDeploymentArchive(mode, tag);
  const future = mode === "future";
  return (
    <main className="tour-index">
      <div className="tour-heading">
        <div>
          <p className="site-eyebrow">{future ? "Deployment plans" : "The archives"}</p>
          <h1>{future ? "Dusk on tour" : "Case studies in chaos"}</h1>
        </div>
        <DeploymentTabs mode={mode} tag={tag} />
      </div>
      {tag && (
        <Link href={"/deployments/" + mode} className="site-cta site-secondary mb-5">
          Clear filter · {tag} <X aria-hidden size={17} />
        </Link>
      )}
      {items.length ? (
        <div className="tour-grid">
          {items.map(({ item, stop }) => (
            <DeploymentArchiveCard key={stop.id} item={item} stop={stop} />
          ))}
        </div>
      ) : (
        <section className="tour-empty">
          <h2>
            {tag
              ? "No matching deployments."
              : future
                ? "No new dates yet."
                : "No field reports yet."}
          </h2>
          <p>{future ? "The wolf is between assignments." : "The evidence locker is empty."}</p>
          <Link className="site-cta" href={future ? "/deployments/past" : "/deployments/future"}>
            {future ? "Browse past deployments" : "See upcoming deployments"}
          </Link>
        </section>
      )}
    </main>
  );
}
