"use client";

import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

export function NotificationBell({
  dashboard = false,
}: { dashboard?: boolean } = {}) {
  const active = usePathname().startsWith("/dashboard") === dashboard;
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/admin/notifications?unreadCount=1", {
          cache: "no-store",
        });

        if (response.status === 401 || response.status === 403) {
          window.clearInterval(interval);
        }
        if (!response.ok) {
          if (!cancelled) setCount(null);
          return;
        }

        const body = await response.json();
        if (!cancelled) setCount(body.unreadCount ?? 0);
      } catch {
        if (!cancelled) setCount(null);
      }
    }

    const interval = window.setInterval(load, 60_000);
    load();

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [active]);

  // Public visitors / unauthenticated users get a 401 and see no bell.
  if (!active || (count == null && !dashboard)) return null;

  return (
    <Link
      href="/dashboard/notifications"
      aria-label={
        count == null
          ? "Notifications"
          : `${count} unread Dusk Ops notifications`
      }
      className={
        dashboard
          ? "ops-icon relative"
          : "relative grid size-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.035] text-lg transition hover:border-dusk-aqua/30 hover:bg-dusk-aqua/10"
      }
    >
      <Bell size={21} aria-hidden />
      {count != null && count > 0 ? (
        <span className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full border border-[#07101b] bg-dusk-pink px-1.5 py-0.5 text-[10px] font-black text-white">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
