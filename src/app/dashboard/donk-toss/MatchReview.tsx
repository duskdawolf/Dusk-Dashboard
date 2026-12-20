"use client";

import { useState } from "react";
import type { Game } from "@/lib/donk-toss/tournament";
import type { Workspace } from "./TournamentControl";

type Decision = "review" | "uphold" | "correct" | "replay";

export function MatchReview({
  current,
  game,
  send,
}: {
  current: Workspace;
  game: Game;
  send: (command: object) => void;
}) {
  const [choice, choose] = useState<Decision>(game.review ? "uphold" : "review");
  const [expanded, expand] = useState(!!game.review);
  const [reason, setReason] = useState("");
  const [preview, show] = useState<number>();
  const seq = current.tournament!.seq;
  const path: Game[] = [];
  for (let slot = game.slot; slot; slot = Math.floor(slot / 2)) {
    path.push(current.matches.find((m) => m.slot === slot)!);
  }
  const name = (id: string | null) => current.players.find((p) => p.id === id)?.alias ?? "TBD";
  const replacement = game.winner === game.a ? game.b : game.a;
  if (game.review_count && !game.review)
    return <p className="font-bold text-amber-300">On hold · Resolve the earlier match first</p>;
  if ((!game.setup && !game.winner) || game.method === "bye" || game.manual) return null;
  const blocked = path.some(
    (m) => m.manual || (!game.review && m.review_count && (m.setup || m.winner || m.review)),
  );
  const resets = choice === "correct" || choice === "replay";
  const impact =
    choice === "review"
      ? "Suspend affected play and pause running clocks. Other courts continue."
      : choice === "uphold"
        ? "Keep results and scores. An official must resume each paused clock."
        : choice === "correct"
          ? "Award the match to " +
            name(replacement) +
            " by ruling without a score. Reset every dependent match."
          : "Replay this match from zero. Reset every dependent match.";
  return (
    <details
      className="rounded-xl border border-amber-300/40 p-3"
      aria-label={"Match review " + game.slot}
      open={expanded}
      onToggle={(e) => expand(e.currentTarget.open)}
    >
      <summary className="cursor-pointer font-bold text-amber-200">
        {game.review ? "Under review · Decide match #" : "Review match #"}
        {game.slot}
      </summary>
      <div className="mt-3 grid gap-3">
        {game.review && (
          <>
            <p className="break-words">Private opening reason · {game.review.reason}</p>
            <label className="form-label">
              Supervisor decision
              <select
                className="form-input"
                value={choice}
                onChange={(e) => {
                  choose(e.target.value as Decision);
                  show(undefined);
                }}
              >
                <option value="uphold">Uphold and release</option>
                {game.winner && <option value="correct">Correct winner to {name(replacement)}</option>}
                <option value="replay">Order supervised replay</option>
              </select>
            </label>
          </>
        )}
        <label className="form-label">
          Private reason for match #{game.slot}
          <textarea
            value={reason}
            className="form-input"
            maxLength={500}
            onChange={(e) => {
              setReason(e.target.value);
              show(undefined);
            }}
          />
        </label>
        {blocked ? (
          <p>Resolve the existing paper hold or overlapping review first.</p>
        ) : (
          <button className="button-secondary" disabled={!reason.trim()} onClick={() => show(seq)}>
            Preview impact
          </button>
        )}
        {preview !== undefined && preview !== seq && (
          <p role="status">The tournament changed. Preview again.</p>
        )}
        {!blocked && preview === seq && (
          <div className="space-y-3">
            <p className="font-bold">{impact}</p>
            <ol>
              {path.map((m) => (
                <li className="border-t border-white/20 py-2 break-words" key={m.id}>
                  #{m.slot} · {name(m.a)} vs {name(m.b)} ·{" "}
                  {m.winner ? name(m.winner) + " won" : m.setup ? "In play" : "Waiting"}
                  {m.court && " · Court " + m.court}
                  {resets && (m.winner || m.setup) && " · Superseded"}
                  {(m.review_count ?? 0) > 1 && " · Another hold remains"}
                </li>
              ))}
            </ol>
            {resets && (
              <p>
                Prior results and actions stay in the audit history. Reassign courts and explicitly start each
                replay.
              </p>
            )}
            <button
              className="button-primary"
              onClick={() =>
                send({
                  kind: choice,
                  matchId: game.id,
                  reason: reason.trim(),
                  confirmed: true,
                  slots: path.map((m) => m.slot),
                  ...(game.review ? { reviewId: game.review.id } : {}),
                  ...(choice === "correct" ? { winner: replacement } : {}),
                })
              }
            >
              {choice === "review" ? "Confirm review hold" : "Confirm decision"}
            </button>
          </div>
        )}
      </div>
    </details>
  );
}
