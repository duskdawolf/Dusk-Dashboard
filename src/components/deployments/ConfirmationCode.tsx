"use client";

import { useState } from "react";
import { Copy } from "lucide-react";

// Private planner only. Never include a confirmation in a URL or share payload.
export function ConfirmationCode({ code }: { code?: string | null }) {
  const [result, setResult] = useState("");
  if (!code?.trim()) return null;
  return (
    <details className="mt-2" onToggle={() => setResult("")}>
      <summary className="cursor-pointer py-3 text-sm font-semibold text-dusk-aqua">
        Confirmation
      </summary>
      <div className="flex flex-wrap items-center gap-2">
        <code className="select-all break-all text-base text-white">{code}</code>
        <button
          type="button"
          className="ops-quiet"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setResult("Copied");
            } catch {
              setResult("Select the code to copy it.");
            }
          }}
        >
          <Copy size={16} aria-hidden />
          Copy
        </button>
        <span role="status" className="ops-small">
          {result}
        </span>
      </div>
    </details>
  );
}
