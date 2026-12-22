"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";

export function TaskShortcut({
  prep,
  task,
}: {
  prep: string;
  task: { id: string; title: string; due: string } | null;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState(false);
  const [done, setDone] = useState("");
  async function complete() {
    if (!task || saving || refreshing) return;
    setSaving(true);
    setError(false);
    setDone("");
    try {
      const res = await fetch("/api/alpha8/con-preps/" + prep + "/records", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resource: "task",
          recordId: task.id,
          values: { status: "done" },
        }),
      });
      if (!res.ok || (await res.json()).row?.status !== "done")
        throw new Error();
      setDone(task.id);
      startTransition(() => router.refresh());
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }
  if (!task && !done) return null;
  return (
    <div className="border-t border-white/10 px-4 py-3">
      <span role="status" className="text-sm text-dusk-aqua">
        {done ? "Task completed" : ""}
      </span>
      {task && done !== task.id && (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="ops-small">Up next{task.due && " · " + task.due}</p>
            <strong className="block [overflow-wrap:anywhere]">
              {task.title}
            </strong>
          </div>
          <button
            type="button"
            className="ops-quiet shrink-0"
            disabled={saving || refreshing}
            onClick={complete}
            aria-label={"Complete " + task.title}
          >
            <Check size={18} />
            {saving ? "Saving…" : "Done"}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="ops-alert mt-2">
          Couldn’t confirm completion. Try again or check the plan.
        </p>
      )}
    </div>
  );
}
