"use client";
import { useState, useEffect, useRef } from "react";
import {
  Monitor,
  Smartphone,
  Radio,
  RotateCcw,
  Play,
  Trophy,
  Sparkles,
  Crown,
  ShieldCheck,
  WifiOff,
  Zap,
} from "lucide-react";
import type { Demo, exhibition } from "@/lib/donk-toss/exhibition";
import type { ActionRequest, Observation } from "@/lib/donk-toss/scoring";
import { Arena } from "./Arena";
import { clockText } from "./live";
import { Remote, Rejected } from "./Remote";
import { Brand, Expand } from "./Brand";
import { Center } from "./Center";

type Result = ReturnType<typeof exhibition>;
type Command = ActionRequest["command"];
const defaults: Demo = { count: 4, size: 16, scene: "arena", elapsed: 0, actions: [] };
const storage = "donk-exhibition-v1";
async function simulate(input: Demo): Promise<Result> {
  const response = await fetch("/api/donk-toss/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const result = await response.json();
  if (!response.ok) throw new Rejected(result.error);
  return result;
}
const toss = (observation: Observation): Command => ({ kind: "toss", observation, confirmed: true });
export function Preview() {
  const [sample, set] = useState<{ result: Result; at: number; input: Demo; baseline: boolean }>();
  const [view, show] = useState("Arena");
  const [court, pick] = useState(1);
  const [drop, offline] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const latest = useRef(0);
  const input = sample?.input ?? defaults;
  const board = sample?.result.board;
  const remote = sample?.result.remotes[court - 1];
  const game = remote?.game;
  const active = game?.state?.position;
  const farewell = active?.turn?.kind === "farewell_pending";
  async function update(next: Demo, baseline = false) {
    const version = ++latest.current;
    setBusy(true);
    report("");
    try {
      const result = await simulate(next);
      if (latest.current !== version) return result;
      set({ input: next, at: Date.now(), result, baseline });
      try {
        sessionStorage.setItem(storage, JSON.stringify(next));
      } catch {}
      return result;
    } catch (e) {
      report(e instanceof Error ? e.message : "Preview unavailable");
      throw e;
    } finally {
      if (latest.current === version) setBusy(false);
    }
  }
  useEffect(() => {
    let saved: Demo | null = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(storage) ?? "null");
    } catch {}
    void update(saved ?? defaults, true).catch(() => saved && update(defaults, true).catch(() => {}));
  }, []);
  function scene(scene: Demo["scene"], patch: Partial<Demo> = {}) {
    pick(1);
    offline("");
    show("Arena");
    void update({ ...defaults, count: input.count, size: input.size, scene, ...patch }, true).catch(() => {});
  }
  function submit(commands: Command[], id?: string, base = input) {
    const elapsed =
      base.elapsed + (base === input ? Math.max(0, Date.now() - (sample?.at ?? Date.now())) : 0);
    const actions = [
      ...base.actions,
      ...commands.map((command) => ({ command, court, id: id ?? crypto.randomUUID(), elapsed })),
    ];
    return update({ ...base, elapsed, actions });
  }
  async function trigger(name: string) {
    if (busy || drop === String(court)) return;
    try {
      let base = input;
      const current = board?.matches.find((m) => m.id === game?.id);
      const expired =
        current?.phase === "regulation" &&
        current.turn?.kind === "first_throw" &&
        clockText(current.clock, (board?.asOfMs ?? 0) + Date.now() - (sample?.at ?? 0)) === "0:00";
      const reset =
        expired ||
        !active?.turn ||
        game?.state?.clock.paused ||
        name === "Skunk" ||
        (name === "Score" && farewell);
      if (reset) {
        base = {
          ...defaults,
          count: input.count,
          size: input.size,
          scene: name === "Skunk" ? "skunk" : "arena",
        };
        await update(base, true);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      const commands =
        name === "Skunk"
          ? [toss({ kind: "snout" }), toss({ kind: "miss" })]
          : name === "Score"
            ? active?.turn?.kind === "second_throw" && !reset
              ? [toss({ kind: active.turn.first.kind === "miss" ? "feet" : "miss" })]
              : [toss({ kind: "feet" }), toss({ kind: "miss" })]
            : [toss({ kind: name === "Sitting" ? "sitting" : "immaculate" })];
      await submit(commands, undefined, base);
    } catch {
      /* Message remains visible and reset stays available. */
    }
  }
  const final = input.scene === "final";
  return (
    <main className={"dt-full dt-demo " + (view === "Arena" ? "on-air" : "")}>
      <header className="dt-demo-head">
        <div>
          <Brand />
          <b className="dt-demo-tag">Preview</b>
        </div>
        <nav>
          {[
            ["Arena", Monitor],
            ["Referee", Smartphone],
            ["Live Center", Radio],
          ].map(([title, Icon]) => (
            <button key={String(title)} aria-pressed={view === title} onClick={() => show(String(title))}>
              <Icon />
              {String(title)}
            </button>
          ))}
        </nav>
        <div>
          <button
            className="dt-icon"
            aria-label="Reset preview"
            title="Reset preview"
            onClick={() => scene("arena", defaults)}
          >
            <RotateCcw />
          </button>
          <Expand />
        </div>
      </header>
      {error && (
        <button className="dt-error" onClick={() => report("")}>
          {error} ×
        </button>
      )}
      {sample && board && remote ? (
        <>
          {view === "Arena" ? (
            <Arena
              board={board}
              at={sample.at}
              stale={false}
              baseline={sample.baseline}
              preview
              staleCourt={drop}
            />
          ) : view === "Referee" ? (
            <div className="dt-remote-lab">
              <div className="dt-companion">
                <Arena
                  board={{ ...board, courts: [String(court)] }}
                  at={sample.at}
                  stale={false}
                  baseline={sample.baseline}
                  preview
                  staleCourt={drop}
                />
              </div>
              <Remote
                key={court}
                data={remote}
                at={sample.at}
                stale={drop === String(court)}
                preview
                send={async (action) => {
                  const result = await submit([action.command], action.id);
                  const row = result.last;
                  if (!row || !("effect" in row)) throw new Rejected("Reset the preview.");
                  return { id: action.id, effect: row.effect, state: row.state };
                }}
              />
            </div>
          ) : (
            <Center preview board={board} stale={false} at={sample.at} />
          )}
          <footer className="dt-lab">
            <div className="dt-settings">
              <label>
                Layout
                <select
                  aria-label="Court layout"
                  value={input.count}
                  disabled={busy}
                  onChange={(e) => scene("arena", { count: Number(e.target.value) })}
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n} court{n === 1 ? "" : "s"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Scene
                <select
                  aria-label="Scene"
                  disabled={busy}
                  value={input.scene === "skunk" ? "arena" : input.scene}
                  onChange={(e) => scene(e.target.value as Demo["scene"])}
                >
                  <option value="arena">Arena</option>
                  <option value="idle">Idle court</option>
                  <option value="bracket">Bracket</option>
                  <option value="final">Championship</option>
                  <option value="overtime">Overtime</option>
                </select>
              </label>
              {input.scene === "bracket" ? (
                <button
                  className="dt-button"
                  onClick={() => scene("bracket", { size: input.size === 16 ? 32 : 16 })}
                >
                  {input.size} players · Switch
                </button>
              ) : (
                <label>
                  Target
                  <select
                    value={court}
                    aria-label="Target court"
                    onChange={(e) => pick(Number(e.target.value))}
                    disabled={busy || final}
                  >
                    {board.courts.map((c) => (
                      <option key={c} value={c}>
                        Court {c}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {view === "Arena" && (
              <div className="dt-triggers">
                {input.scene === "bracket" ? (
                  <button onClick={() => scene("arena")}>
                    <Play />
                    Start play
                  </button>
                ) : (
                  <>
                    <button disabled={busy || drop === String(court)} onClick={() => trigger("Score")}>
                      <Zap />
                      Score
                    </button>
                    <button
                      disabled={busy || drop === String(court)}
                      className="violet"
                      onClick={() => trigger("Immaculate")}
                    >
                      {farewell ? <ShieldCheck /> : <Sparkles />}
                      {farewell ? "Defend" : "Immaculate"}
                    </button>
                    <button
                      disabled={busy || drop === String(court)}
                      className="gold"
                      onClick={() => trigger("Sitting")}
                    >
                      <Crown />
                      Sitting
                    </button>
                    <button disabled={busy || drop === String(court)} onClick={() => trigger("Skunk")}>
                      Skunk
                    </button>
                    <button
                      disabled={busy}
                      className="final"
                      onClick={() => scene(final ? "arena" : "final")}
                    >
                      <Trophy />
                      {final ? "Exit final" : "Final"}
                    </button>
                  </>
                )}
              </div>
            )}
            {view !== "Live Center" && (
              <button
                className="dt-icon"
                aria-pressed={drop === String(court)}
                title="Simulate disconnect"
                aria-label="Simulate disconnect"
                onClick={() => offline(drop === String(court) ? "" : String(court))}
              >
                <WifiOff />
              </button>
            )}
            <small>Synthetic data only</small>
          </footer>
        </>
      ) : (
        <div className="dt-wait">Loading exhibition…</div>
      )}
    </main>
  );
}
