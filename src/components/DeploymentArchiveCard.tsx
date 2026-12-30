import Link from "next/link";
import { ArrowUpRight, PawPrint } from "lucide-react";
import { DeploymentImage } from "@/components/convention-directory/DeploymentImage";
import { DIRECTORY_PLACEHOLDER } from "@/lib/convention-directory/model";
import type { PublicDeployment } from "@/lib/deployments/public";
import { publicText } from "@/lib/deployments/presentation";
import type { ChaosArchiveItem } from "@/types";

export function DeploymentArchiveCard({
  item,
  stop,
}: {
  item: ChaosArchiveItem;
  stop: PublicDeployment;
}) {
  const { event, caseStudy, mediaCount } = item;
  const { title, timing, past, location, href } = stop;
  const images = [
    event.eventType !== "convention" && item.coverImage,
    ...(event.imageCandidates ?? []),
  ].filter((url): url is string => !!url && url !== DIRECTORY_PLACEHOLDER);
  const intro = (past && publicText(caseStudy?.outcome)) || stop.description;

  return (
    <Link href={href} className="tour-card">
      {images.length > 0 ? (
        <DeploymentImage images={images} alt="" className="tour-cover" />
      ) : (
        <div className="tour-cover tour-placeholder" aria-hidden>
          <PawPrint />
          <span>{publicText(event.tag) || "Dusk Induskries"}</span>
        </div>
      )}
      <div className="tour-caption">
        <p>{[timing.status, timing.label].filter(Boolean).join(" · ") || "Dates to come"}</p>
        <h2>
          {title}
          <ArrowUpRight aria-hidden />
        </h2>
        {location && <p>{location}</p>}
        {intro && <p className="mt-3 line-clamp-2">{intro}</p>}
        {past && mediaCount > 0 && (
          <span>
            {mediaCount} {mediaCount === 1 ? "file" : "files"}
          </span>
        )}
      </div>
    </Link>
  );
}
