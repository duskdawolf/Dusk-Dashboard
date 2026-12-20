"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Timer, Trophy, Radio, TriangleAlert, Flag, ShieldCheck } from "lucide-react";
import type { Board, BoardGame } from "@/lib/donk-toss/projection";
import { Bracket, Idle } from "./Bracket";
import { Brand, Expand } from "./Brand";
import { clockText, isActive, roundName, useNow } from "./live";

type Moment = {
  id: string;
  kind: string;
  label: string;
  name: string | null;
  until: number;
  matchId: string;
  winner: boolean;
  reveal: number;
  side?: string | null;
};
export function moments(board: Board, after: number, now: number) {
  const events: Record<string, Moment> = {};
  for (const p of board.feed.items) {
    if (!p.court || p.seq <= after) continue;
    const game = board.matches.find((m) => m.id === p.matchId);
    if (!game) continue;
    const add = (kind: string, label: string, name: string | null, ms: number, side?: string | null) => {
      events[p.court!] = {
        id: p.id,
        kind,
        label,
        name,
        matchId: p.matchId,
        until: now + ms,
        reveal: now + Math.min(2400, ms * 0.55),
        winner: !!game.winner,
        side,
      };
    };
    delete events[p.court];
    if (p.kind === "forfeit") add("win", "Forfeit", game.winner ?? null, board.hold * 1000);
    if (!("resolution" in p) || p.revision !== game.revision) continue;
    if (game.winner) {
      const special =
        game.method === "sitting" ? "Sitting Donk!" : game.method === "skunk" ? "Skunk!" : "Winner";
      add("win", special, game.winner ?? null, board.hold * 1000);
    } else if (p.resolution === "farewell_pending" && game.turn?.kind === "farewell_pending")
      add("immaculate", "Immaculate Donk!", p.player ?? null, 2300);
    else if (p.resolution === "defended") add("defense", "Still alive!", p.player ?? null, 1700);
    else if (p.net?.points && p.net.side)
      add("score", "+" + p.net.points, game[p.net.side] ?? null, 1000, p.net.side);
  }
  return events;
}
function useMoments(board: Board, baseline: boolean, now: number) {
  const previous = useRef<{ id: string; seq: number } | null>(null);
  const [events, set] = useState<Record<string, Moment>>({});
  useEffect(() => {
    const prev = previous.current;
    previous.current = { id: board.sessionId, seq: board.seq };
    if (baseline || !prev || prev.id !== board.sessionId || board.seq < prev.seq) {
      set({});
      return;
    }
    if (board.seq === prev.seq) return;
    const fresh = moments(board, prev.seq, Date.now());
    set((old) => {
      const next = { ...old };
      for (const p of board.feed.items) if (p.seq > prev.seq && p.court) delete next[p.court];
      return { ...next, ...fresh };
    });
  }, [board, baseline]);
  return Object.fromEntries(Object.entries(events).filter(([, e]) => e.until > now));
}

function Burst({ event, game, final, now }: { event: Moment; game: BoardGame; final: boolean; now: number }) {
  const champion = final && event.winner;
  const showTitle = event.winner && now >= event.reveal;
  const label = showTitle ? (champion ? "Champion" : "Winner") : event.label;
  return (
    <div className={"dt-burst " + event.kind + (champion ? " champion" : "")} role="status">
      <div className="dt-rays" />
      {champion &&
        Array.from({ length: 48 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 47) % 100) + "%",
              animationDelay: ((i * 29) % 120) / 100 + "s",
              background: ["#ff782f", "#ffda65", "#ad81ff", "#fff"][i % 4],
            }}
          />
        ))}
      {event.winner ? (
        <Trophy />
      ) : event.kind === "defense" ? (
        <ShieldCheck />
      ) : (
        <img alt="" src="/donk-toss/mark.svg" />
      )}
      <strong>{label}</strong>
      <b style={{ "--len": Math.max(9, event.name?.length ?? 0) } as React.CSSProperties}>{event.name}</b>
      {game.score && (
        <span>
          {game.score.A} – {game.score.B}
          {game.method && " · " + game.method}
        </span>
      )}
      {champion && <small>Runner-up · {game.winner === game.A ? game.B : game.A}</small>}
    </div>
  );
}

function Tile({
  board,
  court,
  game,
  event,
  now,
  serverNow,
  stale,
  final,
}: {
  board: Board;
  court: string;
  game?: BoardGame;
  event?: Moment;
  now: number;
  serverNow: number;
  stale: boolean;
  final: boolean;
}) {
  const held = stale || game?.status === "manual" || game?.status === "review";
  const turn = game?.turn;
  const farewell = turn?.kind === "farewell_pending";
  const overtime = game?.phase === "overtime";
  const clock = game ? clockText(game.clock, serverNow, held) : "";
  const stage = game?.slot === 1 ? board.stages.final : board.stages.preliminary;
  const special = event && event.kind !== "score" && event.matchId === game?.id;
  return (
    <article
      className={"dt-tile" + (farewell ? " farewell" : "") + (held ? " stale" : "")}
      data-court={court}
      data-match={game?.id}
    >
      <div className="dt-tile-head">
        <h2>
          COURT <b>{court.padStart(2, "0")}</b>
        </h2>
        {game ? (
          <span>
            <Timer />
            {overtime ? "OT" : clock}
          </span>
        ) : (
          <span className="dt-idle-tag">Idle</span>
        )}
      </div>
      {game ? (
        <>
          <div className="dt-sides">
            {(["A", "B"] as const).map((side) => {
              const throwing = turn?.player === side;
              return (
                <section key={side} className={"dt-side " + side + (throwing ? " throwing" : "")}>
                  <div
                    className="dt-alias"
                    style={{ "--len": Math.max(7, game[side]?.length ?? 0) } as React.CSSProperties}
                  >
                    {game[side]}
                  </div>
                  <strong
                    key={game.score?.[side]}
                    className={event?.kind === "score" && event.side === side ? "popped" : ""}
                  >
                    {game.score?.[side] ?? "–"}
                  </strong>
                  {throwing && (
                    <div className="dt-throw">
                      <ArrowRight /> {farewell ? "Farewell" : "Throwing"}
                    </div>
                  )}
                  {event?.kind === "score" && event.side === side && (
                    <b key={event.id} className="dt-add">
                      {event.label}
                    </b>
                  )}
                </section>
              );
            })}
          </div>
          <div className="dt-line">
            {held ? (
              <b>
                <TriangleAlert /> {game.status === "review" ? "Under review" : "Score stale"}
              </b>
            ) : farewell ? (
              <b>
                Farewell toss{" "}
                <small>
                  {game[turn.player]} · {game.status === "paused" ? "Paused" : "One response"}
                </small>
              </b>
            ) : game.status === "paused" ? (
              <b>Clock paused</b>
            ) : overtime ? (
              <b>Sudden death</b>
            ) : game.winner ? (
              <b>{game.winner} wins</b>
            ) : (
              <>
                <span>Round {game.round}</span>
                <i />{" "}
                <span>
                  {clock === "0:00"
                    ? "Time expired"
                    : "Throw " + (turn?.kind === "first_throw" ? "1" : "2") + " / 2"}
                </span>
              </>
            )}
          </div>
          <div className="dt-match">
            Match {game.slot} · First to {stage.target} · Win by {stage.margin}
          </div>
          {special && !held && <Burst key={event.id} event={event} game={game} final={final} now={now} />}
        </>
      ) : (
        <Idle board={board} court={court} />
      )}
    </article>
  );
}

export function Arena({
  board,
  at,
  stale,
  baseline,
  preview = false,
  staleCourt,
}: {
  board: Board;
  at: number;
  stale: boolean;
  baseline: boolean;
  preview?: boolean;
  staleCourt?: string;
}) {
  const now = useNow();
  const events = useMoments(board, baseline || stale, now);
  const active = board.matches.filter(isActive);
  const final = board.matches.find((m) => m.slot === 1);
  const focus =
    board.mode === "championship" &&
    final?.court &&
    !active.some((m) => m.slot !== 1) &&
    (isActive(final) || events[final.court]?.winner);
  const courts = focus ? [final!.court!] : board.courts;
  const bracket = !active.length && !Object.values(events).some((e) => e.winner);
  const standby = bracket && board.mode === "standby";
  const subtitle = focus
    ? "Championship"
    : bracket
      ? board.champion
        ? "Final results"
        : "Tournament bracket"
      : new Set(active.map((m) => roundName(m.slot))).size === 1
        ? roundName(active[0].slot)
        : "Arena";
  return (
    <div className={"dt-arena" + (focus ? " dt-final" : "")} data-count={courts.length}>
      <header className="dt-cast">
        {preview ? (
          <div className="dt-series">
            <Trophy />
            {board.title}
          </div>
        ) : (
          <Brand />
        )}
        <div className="dt-centerline">
          {!preview && board.title + " · "}
          {board.status === "under review" ? "Under review" : subtitle}
        </div>
        <div className="dt-air">
          {stale ? (
            <b className="warning">Score stale</b>
          ) : (
            <>
              <Radio />
              {preview ? "Exhibition" : "Venue"}
            </>
          )}
          {!preview && <Expand />}
        </div>
      </header>
      {standby ? (
        <div className="dt-wait">
          <Flag />
          Arena on standby
        </div>
      ) : bracket ? (
        <Bracket board={board} />
      ) : (
        <div
          className="dt-grid"
          style={{ gridTemplateColumns: "repeat(" + courts.length + ",minmax(0,1fr))" }}
        >
          {courts.map((court) => {
            const current = active.find((m) => m.court === court);
            const event = current?.status === "review" ? undefined : events[court];
            const held =
              event?.winner && !board.matches.some((m) => m.court === court && m.status === "assigned")
                ? board.matches.find((m) => m.id === event.matchId && m.winner)
                : undefined;
            return (
              <Tile
                key={court}
                board={board}
                court={court}
                game={current ?? held}
                event={event?.matchId === (current ?? held)?.id ? event : undefined}
                now={now}
                serverNow={board.asOfMs + (stale ? 0 : Math.max(0, now - at))}
                stale={stale || court === staleCourt}
                final={!!focus}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
