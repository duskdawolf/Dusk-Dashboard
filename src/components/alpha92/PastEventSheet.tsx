"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { WorkspaceSheet } from "@/components/alpha8/WorkspaceSheet";
import { EventForm } from "@/components/deployments/EventForm";

export function PastEventSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [type, setType] = useState("public");
  const [busy, setBusy] = useState(false);
  return (
    <WorkspaceSheet
      title="Add past event"
      onClose={onClose}
      busy={busy}
      guardEdits
    >
      <EventForm
        past
        type={type}
        setType={setType}
        busy={busy}
        setBusy={setBusy}
        cancel={onClose}
        save={(id) => {
          router.push("/dashboard/events/" + id);
          onClose();
        }}
      />
    </WorkspaceSheet>
  );
}
