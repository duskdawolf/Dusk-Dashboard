"use client";
import { useState } from "react";
import { WorkspaceSheet } from "./WorkspaceSheet";
import { EditionFinder } from "@/components/deployments/EditionFinder";
import { EventForm } from "@/components/deployments/EventForm";

export function Alpha8AddDeploymentSheet(props: {
  onClose: () => void;
  onCreated: (prepId: string) => Promise<void> | void;
}) {
  const [type, setType] = useState("convention");
  const [busy, setBusy] = useState(false);
  async function open(id: string) {
    await props.onCreated(id);
    props.onClose();
  }
  return (
    <WorkspaceSheet
      title={type === "convention" ? "Find a convention" : "Other event"}
      busy={busy}
      guardEdits={type !== "convention"}
      onClose={props.onClose}
    >
      {type === "convention" ? (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => setType("public")}
            className="mb-2 text-sm font-semibold text-dusk-aqua"
          >
            + Meetup or other event
          </button>
          <EditionFinder open={open} busy={busy} setBusy={setBusy} />
        </>
      ) : (
        <EventForm
          type={type}
          setType={setType}
          busy={busy}
          setBusy={setBusy}
          save={open}
          cancel={props.onClose}
        />
      )}
    </WorkspaceSheet>
  );
}
