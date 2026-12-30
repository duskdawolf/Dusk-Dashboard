import { getChaosArchive } from "@/lib/repository";
import { publicDeployment, chronology } from "@/lib/deployments/public";

export type DeploymentArchiveMode = "future" | "past";

export async function getDeploymentArchive(mode: DeploymentArchiveMode, tag = "") {
  const archive = await getChaosArchive();
  const now = Date.now();
  const needle = tag.trim().toLowerCase();
  return archive
    .map((item) => ({ item, stop: publicDeployment(item.event, now) }))
    .filter(({ stop }) => stop.past === (mode === "past"))
    .filter(
      ({ item: { event }, stop }) =>
        !needle ||
        [event.tag, event.eventType, stop.quarter].some(
          (value) => value?.trim().toLowerCase() === needle,
        ),
    )
    .sort((a, b) => (mode === "past" ? chronology(b.stop, a.stop) : chronology(a.stop, b.stop)));
}
