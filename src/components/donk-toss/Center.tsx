"use client";
import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  ArrowLeft,
  GitFork,
  Radio,
  Trophy,
  ListOrdered,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import type { Board, Play, BoardGame } from "@/lib/donk-toss/projection";
import { Bracket } from "./Bracket";

import { isActive, clockText, roundName, useNow } from "./live";

function describe(play: Play, game: BoardGame) {
  if (!("revision" in play)) {
    if (play.kind === "review") return "Match under review · Play suspended";
    if (play.kind === "uphold") return "Review closed · Original result stands";
    if (play.kind === "correct") return "Supervisor ruling · " + game.winner + " advances";
    if (play.kind === "replay") return "Replay ordered · Awaiting a new start";
    if (play.kind === "start") return "Match started · " + (play.opener ? game[play.opener] : "") + " opens";
    if (play.kind === "forfeit") return play.advances + " advances by forfeit";
    return play.kind === "freeze"
      ? "Play suspended"
      : play.kind === "restore"
        ? "Court restored"
        : "Result under review";
  }
  if (play.kind === "correction") return "Correction · Reverses play #" + play.corrects;
  const o = play.observation;
  const land = (v: { kind: string; hex?: boolean; style?: boolean }) =>
    [v.kind.replaceAll("_", " "), v.hex ? "hex" : "", v.style ? "style" : ""].filter(Boolean).join(" + ");
  const title = o
    ? [
        play.player,
        "·",
        land(o),
        "landing" in o ? "(" + land(o.landing) + ")" : "",
        "displaced" in o && o.displaced ? "· First Donk now " + land(o.displaced) : "",
      ].join(" ")
    : play.kind === "expire"
      ? "Time expired"
      : play.kind === "pause"
        ? "Clock paused"
        : "Clock resumed";
  const result =
    play.resolution === "defended"
      ? "Defense holds · Score restored"
      : play.resolution === "farewell_pending"
        ? "Farewell pending"
        : play.net?.side
          ? game[play.net.side] + " +" + play.net.points
          : play.net
            ? "Round cancels"
            : play.provisional !== undefined
              ? play.provisional + " provisional"
              : "";
  const win = play.winner
    ? play.winner + " wins by " + play.method + (play.advances ? " and advances" : "")
    : play.overtime
      ? "Overtime"
      : "";
  return [title, result, win].filter(Boolean).join(" · ");
}

export function Center({
  board,
  stale,
  at,
  preview = false,
  older,
  initialMatch,
}: {
  board: Board;
  stale: boolean;
  at: number;
  preview?: boolean;
  older?: () => void;
  initialMatch?: string;
}) {
  const [tab, setTab] = useState(initialMatch ? "Play-by-play" : "Scores");
  const [filter, select] = useState(initialMatch || "");
  const [follow, setFollow] = useState(true);
  const [pausedAt, pause] = useState(board.seq);
  const now = useNow();
  const list = useRef<HTMLDivElement>(null);
  const items = board.feed.items.filter(
    (p) => !filter || filter === p.matchId || filter === "court-" + p.court,
  );
  const visible = items.filter((p) => follow || p.seq <= pausedAt);
  function view(match: string) {
    select(match);
    setTab("Play-by-play");
    setFollow(true);
    if (!preview) {
      const url = new URL(location.href);
      url.searchParams.set("match", match);
      history.replaceState(null, "", url);
    }
  }
  useEffect(() => {
    if (follow && list.current) list.current.scrollTop = 0;
  }, [follow, tab]);
  const focus = board.matches.find((m) => m.id === filter);
  const active = board.matches.filter(isActive);
  return (
    <div className="dt-center">
      <header className="dt-spectator">
        {!preview && (
          <a href={"/donk-toss/deployments/" + board.linkId}>
            <ArrowLeft /> {board.edition}
          </a>
        )}
        <div className="dt-title">
          <div>
            <small>{preview ? "Exhibition · " : ""}Live tournament center</small>
            <h1>{board.title}</h1>
          </div>
          <div className={"dt-status" + (stale || board.status === "stale" ? " warn" : "")}>
            {stale ? "Offline · Score stale" : board.finalized ? "Final" : board.status}
          </div>
        </div>
        <div className="dt-caption">
          {board.matches.length + 1} bracket places · {board.courts.length} court
          {board.courts.length === 1 ? "" : "s"} · {board.finalized ? "Signed results" : "Provisional"}{" "}
        </div>
      </header>
      <nav>
        {["Scores", "Bracket", "Play-by-play"].map((label, i) => {
          const Icon = [Radio, GitFork, ListOrdered][i];
          return (
            <button
              key={label}
              aria-pressed={tab === label}
              onClick={() => {
                setTab(label);
                if (label !== "Play-by-play" && !preview) history.replaceState(null, "", location.pathname);
              }}
            >
              <Icon />
              {label}
            </button>
          );
        })}
      </nav>
      {tab === "Scores" ? (
        <>
          {board.champion && (
            <div className="dt-medal">
              <Trophy />
              <div>
                <small>Champion</small>
                <h2>{board.champion}</h2>
                <p>Runner-up · {board.runnerUp}</p>
              </div>
            </div>
          )}
          <div className="dt-score-list">
            {board.courts.map((c) => {
              const game =
                active.find((m) => m.court === c) ??
                board.matches.find((m) => m.court === c && m.status === "assigned") ??
                board.matches
                  .filter((m) => m.court === c)
                  .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
              return game ? (
                <button key={c} className="dt-live-card" onClick={() => view(game.id)}>
                  <header>
                    <b>
                      Court {c} · #{game.slot}
                    </b>
                    <span>
                      {stale || game.status === "manual"
                        ? "Score stale"
                        : game.status === "review"
                          ? "Under review"
                          : game.status === "live"
                            ? clockText(game.clock, board.asOfMs + Math.max(0, now - at))
                            : game.status}
                    </span>
                  </header>
                  {(["A", "B"] as const).map((side) => (
                    <div key={side} className={side}>
                      <b>{game[side]}</b>
                      {game.turn?.player === side && <ArrowRight aria-label="Throwing" />}
                      <strong>{game.score?.[side] ?? "–"}</strong>
                    </div>
                  ))}
                  <footer>
                    {game.winner
                      ? game.winner + " · " + game.method
                      : game.turn?.kind === "farewell_pending"
                        ? "Farewell toss"
                        : game.phase === "overtime"
                          ? "Sudden death"
                          : game.round
                            ? "Round " + game.round + " · " + roundName(game.slot)
                            : "Next up"}{" "}
                    <ChevronRight />
                  </footer>
                </button>
              ) : (
                <div key={c} className="dt-live-card">
                  <header>Court {c}</header>Awaiting match
                </div>
              );
            })}
          </div>
          <h3>Match center</h3>
          {board.matches
            .filter((m) => m.A || m.B)
            .map((m) => (
              <button key={m.id} className="dt-fixture" onClick={() => view(m.id)}>
                <span>#{m.slot}</span>
                <b>
                  {m.A ?? "TBD"} vs {m.method === "bye" ? "Bye" : (m.B ?? "TBD")}
                </b>
                <em>
                  {m.score ? m.score.A + " – " + m.score.B : m.status} {m.method}
                </em>
                <ChevronRight />
              </button>
            ))}
        </>
      ) : tab === "Bracket" ? (
        <Bracket board={board} onPick={view} />
      ) : (
        <>
          <div className="dt-feed-options">
            <select
              value={filter}
              aria-label="Filter plays"
              onChange={(e) => {
                select(e.target.value);
                setFollow(true);
                if (!preview) {
                  const url = new URL(location.href);
                  url.searchParams.delete("match");
                  if (board.matches.some((m) => m.id === e.target.value))
                    url.searchParams.set("match", e.target.value);
                  history.replaceState(null, "", url);
                }
              }}
            >
              <option value="">All courts</option>
              {board.courts.map((c) => (
                <option key={c} value={"court-" + c}>
                  Court {c}
                </option>
              ))}
              {board.matches.map((m) => (
                <option key={m.id} value={m.id}>
                  #{m.slot} · {m.A ?? "TBD"} vs {m.B ?? "TBD"}
                </option>
              ))}
            </select>
            <button
              aria-pressed={follow}
              onClick={() => {
                if (follow) pause(board.seq);
                setFollow(!follow);
              }}
            >
              {follow
                ? "Following"
                : "Latest" + (items.length > visible.length ? " +" + (items.length - visible.length) : "")}
            </button>
          </div>
          {focus && (
            <div className="dt-match-title">
              #{focus.slot} · {focus.A} vs {focus.B ?? (focus.method === "bye" ? "Bye" : "TBD")} ·{" "}
              {focus.score && focus.score.A + " – " + focus.score.B}
            </div>
          )}
          <div
            ref={list}
            className="dt-feed"
            onScroll={(e) => {
              if (e.currentTarget.scrollTop > 48 && follow) {
                pause(board.seq);
                setFollow(false);
              }
            }}
          >
            {visible
              .slice()
              .reverse()
              .map((p) => {
                const game = board.matches.find((m) => m.id === p.matchId)!;
                return (
                  <article key={p.id}>
                    <span>#{p.seq}</span>
                    <div>
                      <small>
                        Court {p.court ?? "–"} · Match {p.slot} {"round" in p && "· Round " + p.round}
                      </small>
                      <p>{describe(p, game)}</p>
                    </div>
                    {"score" in p && p.score && (
                      <b>
                        {p.score.A} – {p.score.B}
                      </b>
                    )}
                  </article>
                );
              })}
            {!visible.length && <p>No recorded plays in this window.</p>}
            {older && board.feed.hasMore && (
              <button className="dt-button" disabled={stale} onClick={older}>
                Load older activity <ChevronDown />
              </button>
            )}
          </div>
        </>
      )}
      {!preview && (
        <footer className="dt-links">
          <a href={"/donk-toss/editions/" + board.editionId}>{board.edition}</a>
          <a href="/donk-toss">All tournaments</a>
        </footer>
      )}
    </div>
  );
}
