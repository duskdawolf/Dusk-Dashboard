"use client";

import { useState } from "react";
import type { SessionRules } from "@/lib/donk-toss/scoring";
import type { Snapshot } from "@/lib/donk-toss/tournament";

type RosterRow = { alias: string; consent: boolean; checkedIn: boolean; withdrawn: boolean };
type Stages = SessionRules["stages"];
const localTime = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export function DrawEditor({
  current,
  defaults,
  link,
  send,
}: {
  current: Omit<Snapshot, "actions"> | null;
  defaults: Stages;
  link: string;
  send: (command: object) => void;
}) {
  const t = current?.tournament;
  const draw = t?.preview;
  const details = draw?.schedule ?? current?.session;
  const stages = draw?.rules.stages ?? t?.rules?.stages ?? defaults;
  const [paste, setPaste] = useState("");
  const [players, setPlayers] = useState<RosterRow[]>(() =>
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
  const review = draw && !editing;
  if (review) {
    const name = (id: string | null) => draw.players.find((p) => p.id === id)?.alias ?? "Bye";
    return (
      <article className="panel space-y-4">
        <div className="eyebrow">Review · Private · {draw.seeding} seeds</div>
        <h2 className="text-2xl font-black">{draw.schedule.title}</h2>
        <p>
          {new Date(draw.schedule.starts_at).toLocaleString()} –{" "}
          {new Date(draw.schedule.ends_at).toLocaleString()}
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
      className="panel space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const field = (key: string) => String(data.get(key) ?? "");
        const rules = (key: string) => ({
          target: Number(field(key + "target")),
          margin: Number(field(key + "margin")),
          skunk: Number(field(key + "skunk")),
          clockMs: Number(field(key + "time")) * 60000 || null,
        });
        send({
          kind: "preview",
          link,
          players,
          replace: !!t?.draw_id,
          courts: Number(field("courts")),
          capacity: Number(field("capacity")),
          seeding: field("seeding"),
          schedule: {
            title: field("title"),
            room: field("room"),
            audience: field("audience"),
            starts_at: new Date(field("start")).toISOString(),
            ends_at: new Date(field("end")).toISOString(),
          },
          stages: { preliminary: rules("preliminary"), final: rules("final") },
        });
      }}
    >
      <h2 className="text-xl font-black">Tournament setup</h2>
      <p>
        Single elimination · Private until separately published · Times in{" "}
        {Intl.DateTimeFormat().resolvedOptions().timeZone}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="form-label">
          Name
          <input className="form-input" name="title" required defaultValue={details?.title} />
        </label>
        <label className="form-label">
          Room
          <input className="form-input" name="room" defaultValue={details?.room ?? ""} />
        </label>
        <label className="form-label">
          Verified start
          <input
            className="form-input"
            type="datetime-local"
            name="start"
            required
            defaultValue={localTime(details?.starts_at)}
          />
        </label>
        <label className="form-label">
          Verified end
          <input
            className="form-input"
            type="datetime-local"
            name="end"
            required
            defaultValue={localTime(details?.ends_at)}
          />
        </label>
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
            defaultValue={draw?.courts ?? (current?.courts.length || 1)}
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
            defaultValue={draw?.capacity ?? t?.capacity ?? 32}
          />
        </label>
        <label className="form-label">
          Draw
          <select className="form-input" name="seeding" defaultValue={draw?.seeding ?? "random"}>
            <option value="random">Randomize for preview</option>
            <option value="manual">Seed in roster order</option>
          </select>
        </label>
      </div>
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
      <h3 className="text-xl font-black">Roster · {checked} checked in</h3>
      <label className="form-label">
        Public-safe names, one per line
        <textarea className="form-input" value={paste} onChange={(e) => setPaste(e.target.value)} />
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
      <button
        className="button-primary disabled:opacity-40"
        disabled={!!paste.trim() || checked < 2 || names.some((_, i) => !!duplicate(i))}
      >
        Preview bracket
      </button>
    </form>
  );
}
