"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { countdown, type Clock } from "@/lib/deployments/presentation";

export function Countdown({ clock }: { clock: Clock }) {
  const router = useRouter();
  const [now, setNow] = useState(clock.now);
  useEffect(() => {
    let refreshing = false;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      // Re-evaluate calendar days in the venue's zone, including DST changes.
      if (!refreshing && time >= clock.midnight) {
        refreshing = true;
        router.refresh();
      }
    };
    tick();
    const id = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", tick);
    };
  }, [clock.midnight, router]);
  return <span className="tabular-nums">{countdown(clock, now)}</span>;
}
