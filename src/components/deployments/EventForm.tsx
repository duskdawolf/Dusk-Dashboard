"use client";
import { FormEvent, useState } from "react";
import { TagInput } from "@/components/alpha91/TagInput";
import { EditionPicker } from "@/components/convention-directory/EditionPicker";
import type { PublicEdition } from "@/lib/convention-directory/model";

export function EventType({
  value,
  change,
}: {
  value: string;
  change: (type: string) => void;
}) {
  return (
    <label className="form-label">
      Event type
      <select
        className="ops-field"
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        <option value="convention">Convention</option>
        <option value="public">Other event</option>
        <option value="meetup">Meetup</option>
        <option value="hosting">Hosting</option>
      </select>
    </label>
  );
}

export function EventForm({
  past = false,
  busy,
  setBusy,
  type,
  setType,
  save,
  cancel,
}: {
  past?: boolean;
  busy: boolean;
  setBusy: (v: boolean) => void;
  type: string;
  setType: (type: string) => void;
  save: (id: string) => Promise<void> | void;
  cancel: () => void;
}) {
  const [edition, select] = useState<PublicEdition | null>(null);
  const [error, setError] = useState("");
  const convention = type === "convention";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const read = (key: string) => String(data.get(key) ?? "").trim();
    const tags = Array.from(
      new Set(
        read("tags")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      ),
    );
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        past ? "/api/alpha92/events" : "/api/alpha8/deployments",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(past
              ? { mode: "past", published: true }
              : { route_visible: true, status: "planning" }),
            event_type: type,
            ...(convention
              ? { convention_edition_id: edition?.id }
              : {
                  title: read("title"),
                  location: read("location") || null,
                  state_code: read("state_code") || null,
                  start_at: new Date(read("start_at")).toISOString(),
                  end_at: read("end_at")
                    ? new Date(read("end_at")).toISOString()
                    : null,
                  event_theme: read("event_theme") || null,
                }),
            description: read("description") || null,
            suiting_mode: read("suiting_mode"),
            tags,
            tag: tags[0] || "Event",
          }),
        },
      );
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error || "Couldn’t save the event.");
      await save(past ? json.event.id : json.prep.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Couldn’t save. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <EventType
        value={type}
        change={(value) => {
          select(null);
          setType(value);
          setError("");
        }}
      />
      {convention ? (
        <EditionPicker selected={edition} onSelect={select} />
      ) : (
        <>
          <label className="form-label">
            Event name
            <input className="ops-field" name="title" required />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="form-label">
              Starts
              <input
                className="ops-field"
                type="datetime-local"
                name="start_at"
                required
              />
            </label>
            <label className="form-label">
              Ends (optional)
              <input
                className="ops-field"
                type="datetime-local"
                name="end_at"
              />
            </label>
          </div>
          <label className="form-label">
            Location (optional)
            <input className="ops-field" name="location" />
          </label>
        </>
      )}
      <details className="rounded-xl bg-white/5 px-3">
        <summary className="py-3 font-semibold text-dusk-aqua">
          More options
        </summary>
        <div className="grid gap-4 pb-4">
          {!convention && (
            <>
              <label className="form-label">
                State code
                <input name="state_code" className="ops-field" />
              </label>
              <label className="form-label">
                Theme
                <input name="event_theme" className="ops-field" />
              </label>
            </>
          )}
          <TagInput
            key={String(convention)}
            defaultTags={convention ? "Convention" : "Event"}
          />
          <label className="form-label">
            Suiting
            <select
              className="ops-field"
              name="suiting_mode"
              defaultValue={past ? "fullsuiting" : "not_suiting"}
            >
              <option value="not_suiting">Not suiting</option>
              <option value="partialing">Partialing</option>
              <option value="fullsuiting">Fullsuiting</option>
            </select>
          </label>
          <label className="form-label">
            Public description
            <textarea name="description" className="ops-field min-h-20" />
          </label>
        </div>
      </details>
      {past && (
        <p className="ops-small">
          This adds a public event to the archive. Leave out private details.
        </p>
      )}
      {error && (
        <p role="alert" className="ops-alert">
          {error}
        </p>
      )}
      <div className="ops-save flex flex-wrap justify-end gap-2">
        <button
          type="button"
          className="ops-quiet"
          disabled={busy}
          onClick={cancel}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="ops-main"
          disabled={busy || (convention && !edition)}
        >
          {busy ? "Saving…" : past ? "Create Case Study" : "Add Deployment"}
        </button>
      </div>
    </form>
  );
}
