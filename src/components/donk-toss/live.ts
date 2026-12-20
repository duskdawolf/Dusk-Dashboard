"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BoardGame } from "@/lib/donk-toss/projection";

export const versionOf = (value: { seq: number }) => value.seq;
export const isActive = (m: BoardGame) => m.reviewLive || ["live", "manual", "paused"].includes(m.status);
export function roundName(slot: number) {
  const count = 2 ** (Math.floor(Math.log2(slot)) + 1);
  return count === 2
    ? "Grand final"
    : count === 4
      ? "Semifinals"
      : count === 8
        ? "Quarterfinals"
        : "Round of " + count;
}

export function useNow() {
  const [now, set] = useState(0);
  useEffect(() => {
    const update = () => set(Date.now());
    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function clockText(clock: BoardGame["clock"], serverNow: number, paused = false) {
  if (!clock?.limitMs) return "Untimed";
  const elapsed = clock.elapsedMs + (clock.paused || paused ? 0 : Math.max(0, serverNow - clock.asOfMs));
  const seconds = Math.ceil(Math.max(0, clock.limitMs - elapsed) / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

type Sample<T> = {
  key: string;
  value: T | null;
  at: number;
  stale: boolean;
  denied: boolean;
  baseline: boolean;
};
const empty = (key: string) => ({ key, value: null, at: 0, stale: false, denied: false, baseline: true });

// A single in-flight poll per view. Never reuse another session's data or
// present a revoked grant as a network failure. Reconnect creates a new baseline.
export function useSnapshot<T>(url: string, interval: number, version?: (v: T) => number, leaseMs = 0) {
  const [sample, set] = useState<Sample<T>>(() => empty(url));
  const poll = useRef<() => void>(() => {});
  useEffect(() => {
    let stopped = false,
      running = false,
      again = false,
      baseline = true;
    let timer: ReturnType<typeof setTimeout>, controller: AbortController;
    set(empty(url));
    function fail() {
      baseline = true;
      set((prev) =>
        prev.key !== url
          ? prev
          : leaseMs && Date.now() - prev.at > leaseMs
            ? { ...empty(url), stale: true }
            : { ...prev, stale: true, baseline: true },
      );
    }
    async function refresh() {
      if (stopped || !url) return;
      if (running) {
        again = true;
        return;
      }
      clearTimeout(timer);
      running = true;
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      try {
        if (!navigator.onLine) throw new Error("Offline");
        const r = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (stopped) return;
        if ([400, 401, 403, 404].includes(r.status)) {
          set({ ...empty(url), denied: true });
          baseline = true;
        } else {
          if (!r.ok) throw new Error("Offline");
          const value: T = await r.json();
          if (stopped) return;
          const next = { value, key: url, at: Date.now(), stale: false, denied: false, baseline };
          set((prev) =>
            prev.key === url && version && prev.value && value && version(prev.value) > version(value)
              ? prev
              : next,
          );
          baseline = false;
        }
      } catch {
        if (!stopped) fail();
      } finally {
        clearTimeout(timeout);
        running = false;
        if (!stopped) {
          timer = setTimeout(refresh, again ? 0 : document.hidden ? Math.max(10000, interval) : interval);
          again = false;
        }
      }
    }
    const resume = () => {
      baseline = true;
      controller?.abort();
      void refresh();
    };
    // A restored history entry must revalidate access before painting data.
    const hide = () => {
      baseline = true;
      controller?.abort();
      set(empty(url));
    };
    const offline = () => {
      controller?.abort();
      fail();
    };
    poll.current = refresh;
    void refresh();
    window.addEventListener("offline", offline);
    window.addEventListener("online", resume);
    window.addEventListener("pageshow", resume);
    window.addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", resume);
    return () => {
      stopped = true;
      controller?.abort();
      clearTimeout(timer);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", resume);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [url, interval, version, leaseMs]);
  return { ...(sample.key === url ? sample : empty(url)), refresh: useCallback(() => poll.current(), []) };
}
