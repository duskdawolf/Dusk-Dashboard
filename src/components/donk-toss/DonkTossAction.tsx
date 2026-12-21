"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export function DonkTossAction({ editionId }: { editionId: string }) {
  const [action, setAction] = useState<{ href: string; label: string }>();
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ editionId });
    async function load() {
      const response = await fetch("/api/admin/donk-toss?" + query, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) return;
      const { editions, activeLinkId, canSetVisibility } = await response.json();
      if (editions[0]?.id !== editionId) return;
      if (activeLinkId) {
        setAction({ href: "/dashboard/donk-toss?linkId=" + activeLinkId, label: "Manage Donk Toss" });
      } else if (canSetVisibility) {
        setAction({ href: "/dashboard/donk-toss?" + query, label: "Set Up Donk Toss" });
      }
    }
    // A failed lookup must never be interpreted as an inactive deployment.
    void load().catch(() => {});
    return () => controller.abort();
  }, [editionId]);

  if (!action) return null;
  return (
    <Link
      href={action.href}
      className="inline-flex min-h-11 items-center rounded-xl border border-cyan-300/25 bg-cyan-300/10 px-4 text-sm font-semibold text-cyan-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
    >
      {action.label}
    </Link>
  );
}
