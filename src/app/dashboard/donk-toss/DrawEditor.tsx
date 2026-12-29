"use client";

import { useState } from "react";
import { localTime, timeZone, when } from "@/lib/deployments/presentation";
import { localInput, sessionTime, zoneLabel, type Edition } from "@/lib/donk-toss/schedule";
import type { SessionRules } from "@/lib/donk-toss/scoring";
import type { Snapshot } from "@/lib/donk-toss/tournament";

type RosterRow = { alias: string; consent: boolean; checkedIn: boolean; withdrawn: boolean };
type Stages = SessionRules["stages"];
function useSessionTime(zone: string, original?: string | null) {
  const [value, setValue] = useState(() => localInput(original, zone));
  const [choice, setChoice] = useState(original);
  const result = sessionTime(value, zone, choice);
  return { ...result, value, setValue, setChoice };
}

function TimeInput({ field, name }: { field: ReturnType<typeof useSessionTime>; name: "start" | "end" }) {
  return (
    <div className="grid content-start gap-2">
      <label className="form-label">
        Verified {name}
        <input
          className="form-input"
          type="datetime-local"
          name={name}
          value={field.value}
          onChange={(e) => field.setValue(e.target.value)}
        />
      </label>
      {field.choices.length > 1 && (
        <select
          className="form-input"
          aria-label={name + " clock offset"}
          value={
            field.choices.find(
              (c) => field.iso && Math.abs(Date.parse(c.iso) - Date.parse(field.iso)) < 60000,
            )?.iso ?? ""
          }
          onChange={(e) => field.setChoice(e.target.value)}
        >
          <option disabled value="">
            Choose time
          </option>
          {field.choices.map((c) => (
            <option key={c.iso} value={c.iso}>
              {c.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

export function DrawEditor({
  current,
  edition,
  defaults,
  link,
  send,
}: {
  current: Omit<Snapshot, "actions"> | null;
  edition: Edition;
  defaults: Stages;
  link: string;
  send: (command: object) => void;
}) {
  const t = current?.tournament;
  const setup = t?.preview;
  const draw = setup && "token" in setup ? setup : null;
  const draft = setup && "kind" in setup ? setup : null;
  const details = setup?.schedule ?? current?.session;
  const stages = draft?.stages ?? draw?.rules.stages ?? t?.rules?.stages ?? defaults;
  const [edited, setEdited] = useState(false);
  const zone = timeZone(edition.timezone);
  const start = useSessionTime(zone, details?.starts_at);
  const end = useSessionTime(zone, details?.ends_at);
  const [paste, setPaste] = useState(draft?.paste ?? "");
  const [players, setPlayers] = useState<RosterRow[]>(
    () =>
      draft?.players ??
      (draw?.players ?? current?.players ?? []).map((p) => ({
        alias: p.alias,
        consent: p.consent,
        checkedIn: true,
        withdrawn: false,
      })),
  );
  const [editing, setEditing] = useState(!draw && !t?.draw_id);
  function change(i: number, patch: Partial<RosterRow>) {
    setPlayers((prev) => prev.map((p, j) => (i === j ? { ...p, ...patch } : p)));
  }
  function add() {
    const rows = paste
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    setEdited(true);
    setPlayers((prev) => [
      ...prev,
      ...rows.map((alias) => ({ alias, consent: false, checkedIn: false, withdrawn: false })),
    ]);
    setPaste("");
  }
  const names = players.map((p) =>
    p.withdrawn ? "" : p.alias.trim().normalize("NFKC").replace(/\s+/g, " ").toLowerCase(),
  );
  const duplicate = (i: number) => names[i] && names.indexOf(names[i]) !== i;
  const checked = players.filter((p) => p.checkedIn && !p.withdrawn).length;
  const timeError =
    start.error ||
    end.error ||
    (start.iso && end.iso && Date.parse(end.iso) <= Date.parse(start.iso)
      ? "Choose an end time after the start."
      : "");
  function previewRequirement() {
    if (paste.trim()) return "add the pasted names to the roster.";
    if (names.some((_, i) => duplicate(i))) return "disambiguate duplicate names.";
    if (checked < 2) return "check in at least two players.";
    if (players.some((p) => !p.checkedIn && !p.withdrawn)) return "check in or withdraw each player.";
    if (!start.iso || !end.iso) return "set both session times.";
  }
  const needs = previewRequirement();
  const review = draw && !editing;
  if (review) {
    const name = (id: string | null) => draw.players.find((p) => p.id === id)?.alias ?? "Bye";
    return (
      <article className="panel space-y-4">
        <div className="eyebrow">Review · Private · {draw.seeding} seeds</div>
        <h2 className="text-2xl font-black">{draw.schedule.title}</h2>
        <p>
          {localTime(draw.schedule.starts_at, zone)} – {localTime(draw.schedule.ends_at, zone)}
          {" · "}
          {draw.schedule.room} · Audience {draw.schedule.audience}
        </p>
        <p>
          {draw.players.length} of {draw.capacity} players · {draw.courts} courts · Single elimination · Rules
          v{draw.rules.version}
        </p>
        {Object.entries(draw.rules.stages).map(([stage, r]) => (
          <p key={stage} className="capitalize">
            {stage} · {r.target} points · lead by {r.margin} · skunk at {r.skunk} ·{" "}
            {r.clockMs ? r.clockMs / 60000 + " min" : "untimed"}
          </p>
        ))}
        <ol className="grid gap-2 sm:grid-cols-2">
          {draw.games.map((g, i) => (
            <li className="card break-words" key={g.a}>
              Match {draw.games.length + i} · {name(g.a)} vs {name(g.b)}
            </li>
          ))}
        </ol>
        <details>
          <summary>Review seeded roster and consent</summary>
          {draw.players.map((p, i) => (
            <p key={p.id}>
              {i + 1}. {p.alias} · {p.consent ? "Public alias" : "Seed only"}
            </p>
          ))}
        </details>
        <p>Confirmation creates the bracket. Courts remain idle and publication stays off.</p>
        <div className="flex flex-wrap gap-3">
          <button className="button-primary" onClick={() => send({ kind: "initialize", token: draw.token })}>
            {t?.draw_id ? "Confirm replacement draw" : "Initialize Tournament"}
          </button>
          <button className="button-secondary" onClick={() => setEditing(true)}>
            Edit roster or draw
          </button>
          {t?.draw_id && <button onClick={() => send({ kind: "discard" })}>Keep original draw</button>}
        </div>
      </article>
    );
  }
  if (!editing)
    return (
      <button className="button-secondary" onClick={() => setEditing(true)}>
        Review pre-play reseeding
      </button>
    );
  return (
    <form
      className="tournament-setup panel space-y-5"
      onChange={() => setEdited(true)}
      onSubmit={(e) => {
        e.preventDefault();
        const save = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "draft";
        if (timeError || (save ? t?.draw_id : needs)) return;
        const data = new FormData(e.currentTarget);
        const field = (key: string) => String(data.get(key) ?? "");
        const rules = (key: string) => ({
          target: Number(field(key + "target")),
          margin: Number(field(key + "margin")),
          skunk: Number(field(key + "skunk")),
          clockMs: Number(field(key + "time")) * 60000 || null,
        });
        send({
          ...(save ? { kind: "saveDraft", paste } : { kind: "preview", replace: !!t?.draw_id }),
          link,
          players,
          courts: Number(field("courts")),
          capacity: Number(field("capacity")),
          seeding: field("seeding"),
          schedule: {
            title: field("title"),
            room: field("room"),
            audience: field("audience"),
            starts_at: start.iso,
            ends_at: end.iso,
          },
          stages: { preliminary: rules("preliminary"), final: rules("final") },
        });
      }}
    >
      <div>
        <h2 className="text-xl font-black">Tournament setup</h2>
        {!t?.draw_id && <p className="mt-1 text-slate-300">Only a name is needed to save a private draft.</p>}
        <p className="mt-1 text-sm text-slate-300">
          {when(edition).label} · {zoneLabel(edition)}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="form-label">
          Name
          <input
            className="form-input"
            name="title"
            required
            maxLength={200}
            pattern=".*\S.*"
            defaultValue={details?.title}
          />
        </label>
        <label className="form-label">
          Room
          <input className="form-input" name="room" maxLength={240} defaultValue={details?.room ?? ""} />
        </label>
        <TimeInput name="start" field={start} />
        <TimeInput name="end" field={end} />
        <label className="form-label">
          Audience
          <select className="form-input" name="audience" defaultValue={details?.audience ?? "pending"}>
            <option value="pending">Pending</option>
            <option value="all">All ages</option>
            <option value="restricted">Restricted · no public feed</option>
          </select>
        </label>
        <label className="form-label">
          Courts
          <input
            className="form-input"
            type="number"
            min="1"
            max="4"
            required
            name="courts"
            defaultValue={setup?.courts ?? (current?.courts.length || 1)}
          />
        </label>
        <label className="form-label">
          Capacity
          <input
            className="form-input"
            name="capacity"
            type="number"
            min="2"
            max="128"
            required
            defaultValue={setup?.capacity ?? t?.capacity ?? 32}
          />
        </label>
        <label className="form-label">
          Draw
          <select className="form-input" name="seeding" defaultValue={setup?.seeding ?? "random"}>
            <option value="random">Randomize for preview</option>
            <option value="manual">Seed in roster order</option>
          </select>
        </label>
      </div>
      <details className="space-y-4">
        <summary className="cursor-pointer py-3 font-semibold text-dusk-aqua">
          Scoring rules · Single elimination
        </summary>
        {Object.entries(stages).map(([stage, r]) => (
          <fieldset key={stage} className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <legend className="mb-2 font-bold capitalize">{stage}</legend>
            {(["target", "margin", "skunk"] as const).map((k) => (
              <label className="form-label capitalize" key={k}>
                {k}
                <input
                  className="form-input"
                  type="number"
                  required
                  name={stage + k}
                  min="1"
                  defaultValue={r[k]}
                />
              </label>
            ))}
            <label className="form-label">
              Minutes · 0 untimed
              <input
                className="form-input"
                type="number"
                min="0"
                required
                name={stage + "time"}
                defaultValue={(r.clockMs ?? 0) / 60000}
              />
            </label>
          </fieldset>
        ))}
      </details>
      <h3 className="text-xl font-black">Roster · {checked} checked in</h3>
      <label className="form-label">
        Public-safe names, one per line
        <textarea
          className="form-input"
          maxLength={16640}
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
        />
      </label>
      <button className="button-secondary" type="button" onClick={add}>
        Add players
      </button>
      {players.map((p, i) => (
        <div key={i} className="flex flex-wrap items-center gap-3 border-t border-dusk-line py-2">
          <input
            className="form-input sm:max-w-64"
            aria-label={"Seed " + (i + 1)}
            required
            maxLength={64}
            value={p.alias}
            onChange={(e) => change(i, { alias: e.target.value })}
          />
          {duplicate(i) && <span role="alert">Disambiguate this name</span>}
          <label>
            <input
              type="checkbox"
              checked={p.checkedIn}
              onChange={(e) => change(i, { checkedIn: e.target.checked })}
            />{" "}
            Checked in
          </label>
          <label>
            <input
              type="checkbox"
              checked={p.consent}
              onChange={(e) => change(i, { consent: e.target.checked })}
            />{" "}
            Alias consent
          </label>
          <label>
            <input
              type="checkbox"
              checked={p.withdrawn}
              onChange={(e) => change(i, { withdrawn: e.target.checked })}
            />{" "}
            Withdraw
          </label>
        </div>
      ))}
      <p>
        Only checked-in players enter the draw. Withdrawn entries are excluded. Without consent only the seed
        is shown publicly.
      </p>
      {t?.draw_id && (
        <label className="block">
          <input type="checkbox" required /> Review replacement of this unplayed bracket and its court
          reservations
        </label>
      )}
      <div className="tournament-actions z-10 rounded-2xl border border-dusk-line bg-dusk-panel p-2 shadow-dusk">
        <div role="status" className="px-1 text-sm">
          {timeError ? (
            <p className="mb-2 text-amber-200">{timeError}</p>
          ) : draft && !edited ? (
            <p className="mb-2 text-dusk-aqua">Draft saved privately</p>
          ) : draw && !t?.draw_id ? (
            <p className="mb-2">Saving a draft replaces this preview.</p>
          ) : (
            needs && <p className="mb-2 text-slate-300">To preview, {needs}</p>
          )}
        </div>
        <div className="flex gap-2">
          {!t?.draw_id && (
            <button
              type="submit"
              value="draft"
              className="button-primary flex-1 justify-center px-2 md:flex-none md:px-5"
              disabled={!!timeError}
            >
              Save draft
            </button>
          )}
          <button
            type="submit"
            value="preview"
            className="button-secondary flex-1 justify-center px-2 disabled:opacity-60 md:flex-none md:px-5"
            disabled={!!needs || !!timeError}
          >
            Preview bracket
          </button>
        </div>
      </div>
    </form>
  );
}
