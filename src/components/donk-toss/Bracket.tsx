"use client";
import { useEffect, useState } from "react";
import { Trophy, ChevronLeft, ChevronRight, GitFork } from "lucide-react";
import type { Board, BoardGame } from "@/lib/donk-toss/projection";
import { roundName, isActive } from "./live";

function Row({ game: m, onPick }: { game: BoardGame; onPick?: (id: string) => void }) {
  const content = (
    <>
      <small>
        #{m.slot} {m.court && " · CT " + m.court} <b>{m.method || m.status}</b>
      </small>
      {(["A", "B"] as const).map((side) => (
        <div key={side} className={m.winner && m.winner === m[side] ? "advance" : ""}>
          <span>{m[side] ?? (m.method === "bye" ? "Bye" : "TBD")}</span>
          <strong>{m.score?.[side] ?? (m.winner && m.winner === m[side] ? "✓" : "")}</strong>
        </div>
      ))}
    </>
  );
  return onPick ? (
    <button className="dt-pair" onClick={() => onPick(m.id)}>
      {content}
    </button>
  ) : (
    <div className="dt-pair">{content}</div>
  );
}

export function Bracket({ board, onPick }: { board: Board; onPick?: (id: string) => void }) {
  const field = board.matches.length + 1;
  const pages = field / 8 > 1 ? field / 8 : 1;
  const [page, set] = useState(0);
  useEffect(() => {
    if (!onPick && pages > 1) {
      const t = setInterval(() => set((n) => (n + 1) % pages), 8500);
      return () => clearInterval(t);
    }
  }, [pages, onPick]);
  const tree = Array.from({ length: Math.log2(field) }, (_, i) => field / 2 ** (i + 1));
  return (
    <div className="dt-bracket">
      <div className="dt-bracket-title">
        <h2>
          <GitFork /> Tournament bracket
        </h2>
        {board.champion && (
          <strong>
            <Trophy /> {board.champion}
          </strong>
        )}
        {pages > 1 && (
          <div>
            {onPick && (
              <button
                className="dt-icon"
                aria-label="Previous bracket page"
                onClick={() => set((page + pages - 1) % pages)}
              >
                <ChevronLeft />
              </button>
            )}
            Page {page + 1} / {pages}
            {onPick && (
              <button
                className="dt-icon"
                aria-label="Next bracket page"
                onClick={() => set((page + 1) % pages)}
              >
                <ChevronRight />
              </button>
            )}
          </div>
        )}
      </div>
      <div className="dt-tree" style={{ "--depth": tree.length } as React.CSSProperties}>
        {tree.map((size) => {
          const rows = board.matches.filter((m) => m.slot >= size && m.slot < 2 * size);
          const start = Math.floor((page * size) / pages);
          return (
            <section key={size}>
              <h3>{roundName(size)}</h3>
              <div>
                {rows.slice(start, start + Math.min(size, Math.ceil(size / pages))).map((m) => (
                  <Row key={m.id} game={m} onPick={onPick} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function Idle({ board, court }: { board: Board; court: string }) {
  const assigned = board.matches.find((m) => m.court === court && m.status === "assigned");
  const pool = board.matches.filter((m) => m.status === "ready").sort((a, b) => b.slot - a.slot);
  const index = board.courts
    .filter((c) => !board.matches.some((m) => m.court === c && (isActive(m) || m.status === "assigned")))
    .indexOf(court);
  const next = assigned ?? pool[index];
  const latest = board.matches
    .filter((m) => m.winner && m.court)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const path = next && board.matches.find((m) => m.slot === next.feeds);
  return (
    <div className="dt-idle">
      <h3>
        <GitFork /> {assigned ? "Next up" : next ? "On deck" : "Live bracket"}
      </h3>
      {next ? <Row game={next} /> : <p>Awaiting match</p>}
      {(path || latest) && (
        <>
          <h4>{path ? "Advances to" : "Last result"}</h4>
          <Row game={(path || latest)!} />
        </>
      )}
      {latest && (
        <div className="dt-advanced">
          <Trophy /> {latest.winner} advances
        </div>
      )}
    </div>
  );
}
