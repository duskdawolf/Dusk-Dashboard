"use client";

import { localTime } from "@/lib/deployments/presentation";
import { MatchReview } from "./MatchReview";
import type { Workspace } from "./TournamentControl";

type Props = {
  current: Workspace;
  zone: string;
  publicEnabled: boolean;
  courtAction: (body: object) => void;
  send: (command: object) => void;
  projectAction: (command: object) => void;
};

export function MatchDesk({ zone, publicEnabled, current, send, projectAction, courtAction }: Props) {
  const { session, courts, matches, players } = current;
  const t = current.tournament!;
  const name = (id: string | null) => players.find((p) => p.id === id)?.alias ?? "TBD";
  const available = courts.filter(
    (c) => !matches.some((m) => m.court === c.court && (!m.winner || m.manual)),
  );
  const ready = matches
    .filter((m) => m.a && m.b && !m.winner && !m.court && !m.review_count)
    .sort((a, b) => b.slot - a.slot);
  const assignments = available
    .slice(0, ready.length)
    .map(({ court }, i) => ({ court, matchId: ready[i].id }));
  const locked = !!t.signed_at;
  const published = session.visibility === "public";
  const final = matches.find((m) => m.slot === 1);
  return (
    <>
      <div className="panel space-y-3">
        <div className="eyebrow">
          {locked ? "Signed results" : "Tournament control"} · Update {t.seq}
        </div>
        {!publicEnabled && <p className="text-amber-200">Private operations · Public coverage locked</p>}
        <h2 className="text-2xl font-black">{session.title}</h2>
        <p>{[localTime(session.starts_at, zone), session.room].filter(Boolean).join(" · ")}</p>
        <p>
          {players.length} competitors ·{" "}
          {session.audience === "all"
            ? "All ages"
            : session.audience === "restricted"
              ? "Restricted"
              : "Audience pending"}{" "}
          · Schedule {session.visibility} · Broadcast {t.broadcast ? "enabled" : "off"}
        </p>
        <p className="text-sm text-slate-300">
          Public coverage requires a public project, active public link and published all-ages session.
          Sign-off stops coverage until reapproved.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            className="button-secondary"
            disabled={!published && (!publicEnabled || session.audience !== "all")}
            onClick={() => {
              if (!confirm("Change publication of this session schedule?")) return;
              const { title, starts_at, ends_at, room, audience } = session;
              projectAction({
                action: "replaceSession",
                sessionId: session.id,
                session: {
                  title,
                  starts_at,
                  ends_at,
                  room,
                  audience,
                  submission: "accepted",
                  visibility: published ? "private" : "public",
                },
              });
            }}
          >
            {published ? "Hide schedule" : "Publish schedule"}
          </button>
          <button
            className="button-secondary"
            disabled={!t.broadcast && (!publicEnabled || !published || session.audience !== "all")}
            onClick={() => {
              if (t.broadcast || confirm("Authorize eligible public coverage for this tournament?"))
                send({ kind: "broadcast", enabled: !t.broadcast });
            }}
          >
            {t.broadcast
              ? "Stop broadcast"
              : locked
                ? "Release signed results"
                : "Authorize provisional coverage"}
          </button>
          {final?.winner && !final.review_count && !locked && (
            <button
              className="button-primary"
              onClick={() => {
                if (confirm("Sign and lock all results? This stops public coverage until reapproved."))
                  send({ kind: "sign", confirmed: true });
              }}
            >
              Sign reviewed bracket
            </button>
          )}
        </div>
        {final?.winner && !final.review_count && (
          <p className="text-xl font-bold text-dusk-aqua">Champion · {name(final.winner)}</p>
        )}
      </div>
      <section className="grid gap-3 sm:grid-cols-2">
        {courts.map(({ court, referee }) => {
          const game = matches.find((m) => m.court === court && (!m.winner || m.manual));
          return (
            <div key={court} className="card min-w-0 space-y-3">
              <div className="eyebrow">
                Court {court} ·{" "}
                {game ? (game.manual ? "Paper hold" : game.setup ? "In play" : "Assigned") : "Idle"}
              </div>
              {game && (
                <p>
                  Match {game.slot} · {name(game.a)} vs {name(game.b)} ·{" "}
                  {new Date(game.updated_at).toLocaleTimeString("en-US", {
                    timeZone: zone,
                    timeZoneName: "short",
                  })}
                </p>
              )}
              <p className="text-sm">
                Referee · {referee === current.operatorId ? "You" : referee ? "Assigned" : "Unassigned"}
              </p>
              {!locked && referee === current.operatorId && (
                <a
                  className="ops-main"
                  href={"/donk-toss/referee?" + new URLSearchParams({ sessionId: session.id, court })}
                >
                  Open remote · Court {court}
                </a>
              )}
              {!locked && current.canAssign && !referee && (
                <button
                  className="ops-main"
                  onClick={() =>
                    projectAction({
                      action: "assignReferee",
                      sessionId: session.id,
                      court,
                      refereeId: current.operatorId,
                    })
                  }
                >
                  Assign me · Court {court}
                </button>
              )}
              {!locked && current.canAssign && (
                <details>
                  <summary className="cursor-pointer py-3 text-dusk-aqua">
                    Manage referee · Court {court}
                  </summary>
                  {referee && <p className="break-all text-sm">{referee}</p>}
                  <form
                    className="space-y-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const refereeId = String(new FormData(e.currentTarget).get("referee")).trim();
                      if (
                        referee &&
                        !confirm(
                          "Replace the referee for court " +
                            court +
                            "? Their current remote will lose access.",
                        )
                      )
                        return;
                      projectAction({ action: "assignReferee", sessionId: session.id, court, refereeId });
                    }}
                  >
                    <input
                      className="form-input"
                      aria-label={"Referee for court " + court}
                      name="referee"
                      placeholder="Referee profile UUID"
                      required
                    />
                    <button className="button-secondary">
                      {referee ? "Replace referee" : "Assign referee"}
                    </button>
                    {referee && (
                      <button
                        type="button"
                        className="ml-3"
                        onClick={() =>
                          confirm("Revoke access to court " + court + "?") &&
                          projectAction({
                            action: "revokeReferee",
                            sessionId: session.id,
                            court,
                            refereeId: referee,
                          })
                        }
                      >
                        Revoke
                      </button>
                    )}
                  </form>
                </details>
              )}
            </div>
          );
        })}
      </section>
      {!!assignments.length && !locked && (
        <button className="button-primary" onClick={() => send({ kind: "assign", assignments })}>
          Assign ready matches · {assignments.map((a) => "Court " + a.court).join(", ")}
        </button>
      )}
      <h3 className="text-xl font-black">Single elimination · Full bracket</h3>
      <section className="grid gap-3 md:grid-cols-2">
        {[...matches]
          .sort((a, b) => Math.floor(Math.log2(b.slot)) - Math.floor(Math.log2(a.slot)) || a.slot - b.slot)
          .map((m) => {
            const p = m.state?.position;
            const matchId = m.id;
            const control = current.controls.find((c) => c.matchId === m.id);
            function adjudicate(kind: "pause" | "resume" | "undo") {
              if (!control) return;
              const reason = prompt(
                "Confirm " + kind + " at revision " + m.revision + ". Enter the ruling reason.",
              );
              if (!reason) return;
              courtAction({
                sessionId: session.id,
                matchId,
                court: m.court,
                assignment: control.assignment,
                expectedRevision: m.revision,
                id: crypto.randomUUID(),
                rulesVersion: t.rules.version,
                rulesHash: t.rules.hash,
                command: kind === "undo" ? { kind, targetId: control.undo, reason } : { kind, reason },
              });
            }
            const official = courts.find((c) => c.court === m.court)?.referee;
            return (
              <article className="card min-w-0 space-y-3" key={matchId}>
                <div className="eyebrow">
                  {m.slot === 1 ? "Grand final" : "Match " + m.slot + " → " + Math.floor(m.slot / 2)}
                  {m.court && " · Court " + m.court}
                </div>
                <h4 className="break-words text-lg font-black">
                  {name(m.a)} {p?.score.A} vs {m.method === "bye" ? "Bye" : name(m.b)} {p?.score.B}
                </h4>
                {m.winner && (
                  <p>
                    {name(m.winner)} · {m.method}
                  </p>
                )}
                {p && !m.winner && (
                  <p>
                    Round {p.round} · {p.phase} ·{" "}
                    {m.manual ? "Paper hold" : m.state?.clock.paused ? "Paused" : p.turn?.kind} · Revision{" "}
                    {m.revision}
                  </p>
                )}
                {!locked && <MatchReview key={m.review?.id ?? m.id} current={current} game={m} send={send} />}
                {!m.review_count && (
                  <>
                    {!locked && !m.winner && m.a && m.b && !m.setup && (
                      <div className="flex flex-wrap gap-2">
                        <label className="form-label">
                          Assign court
                          <select
                            className="form-input"
                            value={m.court ?? ""}
                            onChange={(e) =>
                              send({
                                kind: "assign",
                                assignments: [{ matchId, court: e.target.value || null }],
                              })
                            }
                          >
                            <option value="">Waiting</option>
                            {courts
                              .filter((c) => c.court === m.court || available.includes(c))
                              .map((c) => (
                                <option key={c.court}>{c.court}</option>
                              ))}
                          </select>
                        </label>
                        {official &&
                          (["A", "B"] as const).map((side) => (
                            <button
                              key={side}
                              className="button-primary self-end"
                              onClick={() => {
                                if (confirm("Start match " + m.slot + " on court " + m.court + "?"))
                                  send({ kind: "start", matchId, opener: side });
                              }}
                            >
                              Start · {name(side === "A" ? m.a : m.b)} opens
                            </button>
                          ))}
                      </div>
                    )}
                    {control && (
                      <div className="flex flex-wrap gap-2">
                        {!m.winner && (
                          <button
                            className="button-secondary"
                            onClick={() => adjudicate(m.state?.clock.paused ? "resume" : "pause")}
                          >
                            {m.state?.clock.paused ? "Resume clock" : "Pause clock"}
                          </button>
                        )}
                        {control.undo && (
                          <button className="button-secondary" onClick={() => adjudicate("undo")}>
                            Undo last toss
                          </button>
                        )}
                      </div>
                    )}
                    {m.manual && !m.supervisor && (
                      <button
                        className="button-secondary"
                        onClick={() => {
                          const reason = prompt(
                            "Verify numbered sheets against the last acknowledged score. Enter sheet reference for a separate referee.",
                          );
                          if (reason) send({ kind: "reconcile", matchId, reason });
                        }}
                      >
                        Authorize supervised entry
                      </button>
                    )}
                    {m.manual && m.supervisor && (
                      <p>Supervised entry open for a separate assigned referee.</p>
                    )}
                    {m.setup && (!m.winner || m.manual) && !locked && (
                      <button
                        className="button-secondary"
                        onClick={() => {
                          const reason = prompt(
                            m.manual
                              ? "Confirm both officials reconciled the numbered sheets and receipts. Enter reference."
                              : "Reason for freezing this court",
                          );
                          if (reason) send({ kind: m.manual ? "restore" : "freeze", matchId, reason });
                        }}
                      >
                        {m.manual ? "Verify replay and restore" : "Freeze for paper review"}
                      </button>
                    )}
                    {!locked && !m.winner && !m.manual && m.a && m.b && (
                      <details>
                        <summary>Record a forfeit</summary>
                        {[m.a, m.b].map((winner) => (
                          <button
                            key={winner}
                            className="button-secondary"
                            onClick={() => {
                              const reason = prompt(
                                "Confirm advancement of " +
                                  name(winner) +
                                  ". Enter the reason for the opponent’s forfeit.",
                              );
                              if (reason) send({ kind: "forfeit", matchId, winner, reason });
                            }}
                          >
                            Advance {name(winner)}
                          </button>
                        ))}
                      </details>
                    )}
                  </>
                )}
              </article>
            );
          })}
      </section>
    </>
  );
}
