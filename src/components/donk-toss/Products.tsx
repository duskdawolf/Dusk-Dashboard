"use client";
import { useEffect, useRef, useState } from "react";
import type { Board, Play, RemoteState } from "@/lib/donk-toss/projection";
import { Arena } from "./Arena";
import { Center } from "./Center";
import { Remote, Rejected } from "./Remote";
import { Brand } from "./Brand";
import { useSnapshot, versionOf } from "./live";

const api = "/api/donk-toss/";
function Waiting({ denied, stale }: { denied: boolean; stale: boolean }) {
  return (
    <div className="dt-wait">
      <Brand />
      {denied ? "Access unavailable" : stale ? "Connection interrupted" : "Waiting for confirmed state"}
    </div>
  );
}

export function Venue({ id }: { id: string }) {
  const sample = useSnapshot<Board>(
    api + "venue?sessionId=" + encodeURIComponent(id),
    1800,
    versionOf,
    30000,
  );
  return (
    <div className="dt-full dt-output">
      {sample.value ? <Arena board={sample.value} {...sample} /> : <Waiting {...sample} />}
    </div>
  );
}

type Assignment = { id: string; court: string; title: string };
function Pair() {
  const sample = useSnapshot<{ sessions: Assignment[] }>(
    "/api/projects/referee-sessions",
    12000,
    undefined,
    30000,
  );
  return (
    <div className="dt-remote">
      <Brand />
      <h1>Referee remote</h1>
      {sample.denied ? (
        <a className="dt-button" href="/login?next=/donk-toss/referee">
          Sign in to see assignments
        </a>
      ) : sample.value?.sessions.length ? (
        sample.value.sessions.map((s) => (
          <a
            className="dt-button"
            key={s.id + s.court}
            href={"/donk-toss/referee?sessionId=" + s.id + "&court=" + encodeURIComponent(s.court)}
          >
            {s.title} · Court {s.court}
          </a>
        ))
      ) : (
        <p>{sample.stale ? "Offline · Reconnect to pair" : "Waiting for an assignment"}</p>
      )}
    </div>
  );
}

export function Official({ id, court }: { id: string; court: string }) {
  const url = id && court ? api + "court?" + new URLSearchParams({ sessionId: id, court }) : "";
  const sample = useSnapshot<RemoteState>(url, 2000, versionOf, 30000);
  const data = sample.value;
  return (
    <div className="dt-full dt-phone">
      {!url ? (
        <Pair />
      ) : (
        <>
          {data ? (
            <Remote
              data={data}
              key={url}
              stale={sample.stale}
              at={sample.at}
              send={async (input) => {
                try {
                  const r = await fetch(api + "court", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    cache: "no-store",
                    body: JSON.stringify(input),
                    signal: AbortSignal.timeout(9000),
                  });
                  const result = await r.json();
                  if (!r.ok) {
                    if ([400, 401, 403, 404, 409].includes(r.status)) throw new Rejected(result.error);
                    throw new Error("Unknown acknowledgement");
                  }
                  return result;
                } finally {
                  sample.refresh();
                }
              }}
            />
          ) : (
            <Waiting {...sample} />
          )}
          <a className="dt-back" href="/donk-toss/referee">
            All assignments
          </a>
        </>
      )}
    </div>
  );
}

export function Spectator({ id, match }: { id: string; match?: string }) {
  const url = api + "live?limit=100&sessionId=" + encodeURIComponent(id);
  const sample = useSnapshot<Board>(url, 3500, versionOf, 30000);
  return (
    <div className="dt-full dt-public">
      <div className="dt-public-top">
        <a href="/donk-toss">
          <Brand />
        </a>
      </div>
      {sample.value ? (
        <Timeline
          key={id + "/" + sample.value.historyVersion}
          board={sample.value}
          url={url}
          at={sample.at}
          initialMatch={match}
          stale={sample.stale}
          refresh={sample.refresh}
        />
      ) : (
        <Waiting {...sample} />
      )}
    </div>
  );
}

function Timeline({
  board,
  url,
  at,
  initialMatch,
  stale,
  refresh,
}: {
  board: Board;
  url: string;
  at: number;
  initialMatch?: string;
  stale: boolean;
  refresh: () => void;
}) {
  const [feed, set] = useState(board.feed);
  const [notice, note] = useState("");
  const pending = useRef(false);
  const gap = useRef<number | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const merge = (a: Play[], b: Play[]) =>
    [...new Map([...a, ...b].map((p) => [p.id, p])).values()].sort((a, b) => a.seq - b.seq);
  async function load(before: number, bridge: number | null = null) {
    if (pending.current) return;
    pending.current = true;
    note("Backfilling confirmed plays…");
    const ctrl = new AbortController();
    controller.current = ctrl;
    try {
      let cursor = before;
      for (;;) {
        const r = await fetch(url + "&before=" + cursor, {
          cache: "no-store",
          signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(7000)]),
        });
        if (!r.ok) {
          refresh();
          throw new Error();
        }
        const older = (await r.json()) as Board;
        if (ctrl.signal.aborted || older.sessionId !== board.sessionId) return;
        set((prev) => ({
          items: merge(prev.items, older.feed.items),
          hasMore: bridge === null ? older.feed.hasMore : prev.hasMore,
        }));
        const first = older.feed.items[0]?.seq;
        if (!bridge || !older.feed.hasMore || !first || first <= bridge || first >= cursor) break;
        cursor = first;
      }
      gap.current = null;
      note("");
    } catch {
      if (!ctrl.signal.aborted) note("Backfill interrupted. Reconnect to retry.");
    } finally {
      pending.current = false;
    }
  }
  useEffect(() => {
    if (stale) return;
    const last = feed.items.at(-1)?.seq,
      first = board.feed.items[0]?.seq;
    if (last && first && first > last && board.feed.hasMore) gap.current = last;
    if (gap.current && first && !pending.current) void load(first, gap.current);
    set((prev) => ({
      items: merge(prev.items, board.feed.items),
      hasMore: prev.items.length ? prev.hasMore : board.feed.hasMore,
    }));
  }, [board, stale]);
  return (
    <>
      {notice && (
        <p role="status" className="dt-note">
          {notice}
        </p>
      )}
      <Center
        board={{ ...board, feed }}
        at={at}
        stale={stale}
        initialMatch={initialMatch}
        older={() => void load(feed.items[0]?.seq ?? board.seq + 1)}
      />
    </>
  );
}
