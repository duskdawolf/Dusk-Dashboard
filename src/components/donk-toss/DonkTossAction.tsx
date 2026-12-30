"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { TournamentLink } from "@/lib/donk-toss/schedule";
import { TournamentShortcuts } from "./TournamentShortcuts";

export function DonkTossAction({ editionId }: { editionId: string }) {
  const [action, setAction] = useState<TournamentLink | "setup" | "retry">();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const response = await fetch("/api/admin/donk-toss?" + new URLSearchParams({ editionId }), {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      const { editions, active, canSetVisibility } = await response.json();
      if (controller.signal.aborted || editions[0]?.id !== editionId) return;
      setAction(active[0] ?? (canSetVisibility ? "setup" : undefined));
    }
    void load().catch(() => {
      if (!controller.signal.aborted) setAction("retry");
    });
    return () => controller.abort();
  }, [editionId]);

  if (!action) return null;
  if (typeof action === "string")
    return (
      <Link href={"/dashboard/donk-toss?editionId=" + editionId} className="ops-quiet w-full">
        <img src="/donk-toss/mark.svg" width={24} height={24} alt="" />
        {action === "setup" ? "Set Up Donk Toss" : "Check Donk Toss access"}
      </Link>
    );
  return (
    <div className="w-full min-w-0">
      <TournamentShortcuts link={action} compact />
    </div>
  );
}
