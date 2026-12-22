"use client";
import { useEffect } from "react";

const key = (userId: string) => "pending-editions:" + userId;
export function legacyChoices(userId: string): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key(userId)) || "[]");
    return Array.isArray(saved)
      ? saved.filter(
          (v) =>
            typeof v === "string" &&
            /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v),
        )
      : [];
  } catch {
    return [];
  }
}

export async function syncPending(
  userId: string,
  body?: object,
): Promise<string[]> {
  const res = await fetch("/api/deployments/pending", {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, userId }),
        }
      : {}),
  });
  const result = await res.json();
  if (!res.ok || result.userId !== userId || !Array.isArray(result.ids))
    throw new Error("Pending choices couldn’t sync. Try again.");
  return result.ids;
}

export async function loadPending(userId: string) {
  const saved = legacyChoices(userId);
  if (!saved.length) return syncPending(userId);
  let ids: string[] = [];
  for (let i = 0; i < saved.length; i += 100)
    ids = await syncPending(userId, {
      action: "import",
      ids: saved.slice(i, i + 100),
    });
  // Clear only after acknowledgement. A concurrent old tab may have added more.
  try {
    if (JSON.stringify(legacyChoices(userId)) === JSON.stringify(saved))
      localStorage.removeItem(key(userId));
  } catch {}
  return ids;
}

export function ImportPendingSelections({ userId }: { userId: string }) {
  useEffect(() => {
    if (legacyChoices(userId).length)
      void loadPending(userId).catch(() => {
        /* Retry inside the finder. */
      });
  }, [userId]);
  return null;
}
