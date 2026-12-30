"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Alpha8WorkspaceEditor } from "@/components/alpha8/Alpha8WorkspaceEditor";
import type { PublicEdition } from "@/lib/convention-directory/model";

const actions = [
  ["task", "Task"],
  ["packing", "Pack"],
  ["hotel", "Hotel"],
  ["cost", "Cost"],
] as const;
type Action = (typeof actions)[number][0];

// Both entry points use the same sheet and owner-checked records endpoint.
// Overview deliberately receives only task labels and IDs for the parent picker.
export function QuickEntry({
  prep,
  title,
  tasks,
  workspace,
}: {
  prep: string;
  title: string;
  tasks: { id: string; title: string }[];
  workspace?: { hotels?: PublicEdition["hotels"]; refresh: () => Promise<void> };
}) {
  const [mode, setMode] = useState<Action | null>(null);
  const [saved, setSaved] = useState("");
  const router = useRouter();

  return (
    <div className={workspace ? "" : "border-t border-white/10 p-3"}>
      <div className={workspace ? "grid grid-cols-4 gap-2" : "grid grid-cols-3 gap-2"}>
        {actions
          .filter(([key]) => workspace || key !== "hotel")
          .map(([key, label]) => (
            <button
              type="button"
              key={key}
              className="ops-quiet !gap-1 !px-1"
              aria-haspopup="dialog"
              onClick={() => {
                setSaved("");
                setMode(key);
              }}
            >
              <Plus size={16} aria-hidden />
              {label}
            </button>
          ))}
      </div>
      <div role="status" className="text-sm text-dusk-aqua empty:hidden mt-2">
        {saved}
      </div>
      {mode && (
        <Alpha8WorkspaceEditor
          conPrepId={prep}
          planTitle={title}
          mode={mode}
          tasks={tasks}
          hotels={workspace?.hotels}
          onClose={() => setMode(null)}
          onSaved={async () => {
            setSaved(
              {
                task: "Task added",
                packing: "Packing item added",
                cost: "Cost added",
                hotel: "Hotel added",
              }[mode],
            );
            if (workspace) await workspace.refresh();
            else router.refresh();
          }}
        />
      )}
    </div>
  );
}
