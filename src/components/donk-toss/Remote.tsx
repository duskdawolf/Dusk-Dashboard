"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Crown,
  Footprints,
  Hexagon,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Timer,
  X,
} from "lucide-react";
import type { RemoteState } from "@/lib/donk-toss/projection";
import { firstRound, permittedOutcomes, resolveToss } from "@/lib/donk-toss/round";
import type { ActionRequest, Observation, Receipt } from "@/lib/donk-toss/scoring";
import { clockText, useNow } from "./live";
import { Brand } from "./Brand";

type Command = ActionRequest["command"];
export type Submission = Omit<ActionRequest, "refereeId"> & { assignment: string; paper?: string };
export type Ack = { state: Receipt["state"]; effect: Receipt["effect"]; id: string };
export class Rejected extends Error {}
type Props = {
  data: RemoteState;
  at: number;
  stale: boolean;
  preview?: boolean;
  send: (input: Submission) => Promise<Ack>;
};

function result(effect: Ack["effect"]) {
  if (effect.kind === "round")
    return (effect.award ? "+" + effect.award : "Even round") + " · Retrieve Donks";
  if (effect.kind === "provisional") return effect.value + " provisional · Throw recorded";
  if (effect.kind === "defended") return "Still alive · Score restored";
  return effect.kind.replaceAll("_", " ") + " confirmed";
}

export function Remote({ data, at, stale, preview, send }: Props) {
  const { game, court, sessionId, assignment } = data;
  const storage = "donk-pending/" + sessionId + "/" + court;
  const [pending, setPending] = useState<Submission | null>(null);
  const [confirm, setConfirm] = useState<Submission | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [waitFor, wait] = useState(0);
  const lock = useRef(false);
  const tap = useRef({ at: -Infinity, x: 0, y: 0, sent: false });
  const [paper, setPaper] = useState("");
  const [reason, setReason] = useState("");
  const [review, setReview] = useState<"undo" | "pause" | "resume" | null>(null);
  const [landing, choose] = useState<"feet" | "snout" | "miss" | null>(null);
  const [hex, middle] = useState(false),
    [style, flair] = useState(false);
  const [mode, interaction] = useState<"ordinary" | "leaner" | "knock_out">("ordinary");
  const [final, displaced] = useState<"feet" | "snout" | "miss" | null>(null);
  const [finalHex, setFinalHex] = useState(false);
  const now = useNow();
  function reset() {
    choose(null);
    middle(false);
    flair(false);
    interaction("ordinary");
    displaced(null);
    setFinalHex(false);
    setReview(null);
    setReason("");
    setConfirm(null);
  }
  useEffect(() => {
    if (preview) return;
    try {
      setPending(JSON.parse(sessionStorage.getItem(storage) || "null"));
    } catch {
      setMessage("Enable session storage before scoring.");
    }
  }, [storage, preview]);
  useEffect(() => {
    reset();
    setPaper("");
  }, [game?.revision]);
  useEffect(() => {
    reset();
    wait(0);
    setMessage("");
    setPaper("");
  }, [game?.id, assignment]);
  useEffect(() => {
    if (!pending && !busy && confirm && confirm.expectedRevision !== game?.revision) reset();
    if (!pending || busy || !game) return;
    if (game.id === pending.matchId && game.actions.some((a) => a.id === pending.id)) {
      sessionStorage.removeItem(storage);
      setPending(null);
      setMessage("Recovered acknowledged action.");
    }
  }, [game?.revision, game?.id, assignment, pending, busy, storage]);
  const state = game?.state,
    position = state?.position;
  const turn = position?.turn;
  const options = permittedOutcomes(turn ?? null);
  const stage = data.rules.stages[game?.stage ?? "preliminary"];
  const paused = state?.clock.paused;
  const time = clockText(
    state ? { ...state.clock, limitMs: stage.clockMs } : null,
    data.nowMs + Math.max(0, now - at),
    stale,
  );
  const due = time === "0:00" && position?.phase === "regulation" && !state?.clock.expired;
  const reviewing = game?.status === "review";
  const held = game?.status === "manual";
  const blocked =
    reviewing ||
    busy ||
    stale ||
    !!pending ||
    !!confirm ||
    data.signed ||
    !!(game && waitFor > game.revision) ||
    (held && (!game?.paperOpen || !paper.trim()));
  const undone = new Set(game?.actions.map((a) => a.target).filter(Boolean));
  const last = game?.actions
    .slice()
    .reverse()
    .find((a) => a.kind === "toss" && !undone.has(a.id));
  async function submit(item: Submission) {
    if (
      reviewing ||
      lock.current ||
      stale ||
      item.assignment !== assignment ||
      item.matchId !== game?.id ||
      item.expectedRevision !== game.revision
    )
      return;
    lock.current = true;
    tap.current.sent = true;
    try {
      if (!preview) {
        try {
          sessionStorage.setItem(storage, JSON.stringify(item));
        } catch {
          setMessage("Enable session storage before scoring.");
          return;
        }
      }
      setBusy(true);
      setPending(item);
      setMessage("");
      setConfirm(null);
      const receipt = await send(item);
      if (!preview) sessionStorage.removeItem(storage);
      setPending(null);
      wait(receipt.state.revision);
      reset();
      setMessage(result(receipt.effect));
    } catch (error) {
      if (error instanceof Rejected) {
        if (!preview) sessionStorage.removeItem(storage);
        setPending(null);
        if (error.message === "Terminal confirmation required") setConfirm(item);
        else setMessage(error.message);
      } else setMessage("Unconfirmed. Check connection and reconcile before continuing.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function act(command: Command) {
    if (!game || !assignment || blocked) return;
    const item = {
      command,
      sessionId,
      assignment,
      court,
      id: crypto.randomUUID(),
      matchId: game.id,
      expectedRevision: game.revision,
      rulesHash: data.rules.hash,
      rulesVersion: data.rules.version,
      ...(held ? { paper: paper.trim() } : {}),
    };
    if (command.kind === "toss" && command.observation.kind === "sitting") setConfirm(item);
    else void submit(item);
  }
  function toss(observation: Observation) {
    act({ kind: "toss", observation });
  }
  function finish() {
    if (!landing) return;
    if (landing === "miss") return toss({ kind: "knock_out", landing: { kind: "miss" } });
    const normal = { kind: landing, hex, style };
    if (mode === "knock_out" && final)
      toss({
        kind: mode,
        landing: normal,
        firstFinal: final === "miss" ? { kind: "miss" } : { kind: final, hex: finalHex },
      });
    else if (mode === "leaner") toss({ kind: mode, landing: normal });
    else if (mode === "ordinary") toss(normal);
  }
  const estimate =
    landing && landing !== "miss"
      ? resolveToss(firstRound("A"), stage, { kind: landing, hex, style }, false).effect
      : null;
  const canRetry =
    game &&
    pending &&
    game.id === pending.matchId &&
    assignment === pending.assignment &&
    game.revision === pending.expectedRevision;
  const farewell = turn?.kind === "farewell_pending";
  return (
    <div
      className="dt-remote"
      onClickCapture={(e) => {
        // The next turn (or retry prompt) can land under the same thumb.
        if (!e.detail || !(e.target as Element).closest("button")) return;
        const last = tap.current;
        if (
          last.sent &&
          e.timeStamp - last.at < 380 &&
          Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24
        ) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        tap.current = { at: e.timeStamp, x: e.clientX, y: e.clientY, sent: false };
      }}
    >
      <header>
        <Brand />
        <span className={"dt-status" + (stale ? " warn" : "")}>
          {stale ? "Offline" : busy ? "Submitting" : preview ? "Preview" : "Connected"}
        </span>
      </header>
      <div className="dt-remote-title">
        <b>
          Court {court} · {game ? "Match " + game.slot : "Ready"}
          {game && game.attempt > 0 && <small> · Attempt {game.attempt + 1}</small>}
          <small> · Rev {game?.revision ?? 0}</small>
        </b>
        <span>
          <Timer />
          {position?.phase === "overtime" ? "Overtime" : time}
        </span>
      </div>
      {game && (
        <div className="dt-versus">
          {(["A", "B"] as const).map((side) => (
            <div key={side} className={side + (turn?.player === side ? " up" : "")}>
              <b>{game[side]}</b>
              <strong>{position?.score[side] ?? "–"}</strong>
            </div>
          ))}
        </div>
      )}
      <div aria-live="polite" className="dt-feedback">
        {stale
          ? "Score stale · Inputs locked"
          : reviewing
            ? "Under review · Stop play"
            : busy
              ? "Waiting for acknowledgement…"
              : message || data.title}
      </div>
      {pending && !busy && (
        <section className="dt-confirm">
          <b>
            Unconfirmed{" "}
            {pending.command.kind === "toss"
              ? pending.command.observation.kind.replaceAll("_", " ")
              : pending.command.kind}{" "}
            · revision {pending.expectedRevision}
          </b>
          <p>Reconcile with the last acknowledged score. Never re-enter an uncertain throw.</p>
          {canRetry && (
            <button disabled={stale || reviewing} onClick={() => submit(pending)}>
              Retry same action
            </button>
          )}
          <button
            onClick={() => {
              if (
                window.confirm("Discard only this unconfirmed local input after reviewing court receipts?")
              ) {
                sessionStorage.removeItem(storage);
                setPending(null);
                setMessage("Local input cleared.");
              }
            }}
          >
            Discard after review
          </button>
        </section>
      )}
      {confirm && (
        <section className="dt-confirm" role="alertdialog" aria-label="Confirm match result">
          <h2>End this match?</h2>
          <p>
            {confirm.command.kind === "toss"
              ? turn && game?.[turn.player] + " · " + confirm.command.observation.kind.replaceAll("_", " ")
              : "Time expired"}{" "}
            · This ruling advances the winner.
          </p>
          <button
            disabled={stale || busy || reviewing}
            onClick={() =>
              submit({ ...confirm, command: { ...confirm.command, confirmed: true } as Command })
            }
          >
            Confirm result
          </button>
          <button onClick={() => setConfirm(null)}>Cancel</button>
        </section>
      )}
      {held && (
        <div className="dt-confirm">
          Paper hold · Electronic play suspended
          {game?.paperOpen && (
            <label>
              Supervised entry · sheet and line
              <input value={paper} onChange={(e) => setPaper(e.target.value)} />
            </label>
          )}
        </div>
      )}
      {!game || !state ? (
        <p className="dt-turn">Waiting for Master Control to start the next match.</p>
      ) : (
        <>
          {game.winner ? (
            <div className="dt-turn">
              <TrophyLabel /> {game.winner} wins · {game.method}
              <small>Wait for your next assignment.</small>
            </div>
          ) : (
            <div className={"dt-turn" + (farewell ? " gold" : "")}>
              <small>
                Round {position?.round} ·{" "}
                {paused
                  ? "Paused"
                  : farewell
                    ? "Farewell toss"
                    : position?.phase === "overtime"
                      ? "Sudden death"
                      : turn?.kind === "first_throw"
                        ? "First throw"
                        : "Second throw"}
              </small>
              {turn && (
                <b>
                  <ArrowRight /> {game[turn.player]} throws
                </b>
              )}
              {farewell && (
                <p>
                  {turn.mat === "occupied"
                    ? "Leave mat unchanged. Immaculate or Leaner defends."
                    : "Clear mat. Only Immaculate defends."}
                </p>
              )}
            </div>
          )}
          {!confirm && (
            <fieldset disabled={blocked} className="dt-pad">
              {review ? (
                <div className="dt-confirm">
                  <label>
                    {review} reason
                    <input value={reason} autoFocus onChange={(e) => setReason(e.target.value)} />
                  </label>
                  <button
                    disabled={!reason.trim()}
                    onClick={() => {
                      if (review === "undo" && last) act({ kind: "undo", targetId: last.id, reason });
                      else if (review !== "undo") act({ kind: review, reason });
                    }}
                  >
                    Confirm {review}
                  </button>
                  <button onClick={reset}>Cancel</button>
                </div>
              ) : (
                <>
                  {turn &&
                    !paused &&
                    !game.winner &&
                    (due && turn.kind === "first_throw" ? (
                      <button onClick={() => act({ kind: "expire" })}>Resolve expiry</button>
                    ) : landing ? (
                      <div className="dt-adjust">
                        <button onClick={reset}>
                          <ChevronLeft /> {landing} down ·{" "}
                          {estimate?.kind === "provisional" ? estimate.value : 0} provisional
                        </button>
                        {landing !== "miss" && (
                          <>
                            <div className="dt-actions">
                              <button aria-pressed={hex} onClick={() => middle(!hex)}>
                                <Hexagon /> Middle Hex
                              </button>
                              <button aria-pressed={style} onClick={() => flair(!style)}>
                                <Star /> Style
                              </button>
                              {(["leaner", "knock_out"] as const).map(
                                (k) =>
                                  options.includes(k) && (
                                    <button
                                      key={k}
                                      aria-pressed={mode === k}
                                      onClick={() => interaction(mode === k ? "ordinary" : k)}
                                    >
                                      {k === "leaner" ? "Leaner" : "Knock-Out"}
                                    </button>
                                  ),
                              )}
                            </div>
                            {mode === "knock_out" && (
                              <>
                                <p>First Donk’s final landing</p>
                                <div className="dt-actions">
                                  {(["miss", "feet", "snout"] as const).map((k) => (
                                    <button
                                      key={k}
                                      onClick={() => {
                                        displaced(k);
                                        setFinalHex(false);
                                      }}
                                      aria-pressed={k === final}
                                    >
                                      {k}
                                    </button>
                                  ))}
                                  {final && final !== "miss" && (
                                    <button aria-pressed={finalHex} onClick={() => setFinalHex(!finalHex)}>
                                      Final hex
                                    </button>
                                  )}
                                </div>
                              </>
                            )}
                          </>
                        )}
                        <button
                          className="hot"
                          onClick={finish}
                          disabled={mode === "knock_out" && landing !== "miss" && !final}
                        >
                          <Check /> Confirm throw
                        </button>
                      </div>
                    ) : (
                      <div className="dt-actions">
                        <button className="miss wide" onClick={() => toss({ kind: "miss" })}>
                          <X /> Miss
                        </button>
                        <button onClick={() => choose("feet")}>
                          <Footprints /> Feet down
                        </button>
                        <button onClick={() => choose("snout")}>
                          <Target /> Snout down
                        </button>
                        <button className="magic" onClick={() => toss({ kind: "immaculate" })}>
                          <Sparkles /> Immaculate
                        </button>
                        <button className="sitting" onClick={() => toss({ kind: "sitting" })}>
                          <Crown /> Sitting Donk
                        </button>
                        {options.includes("leaner_defense") && (
                          <button className="wide" onClick={() => toss({ kind: "leaner_defense" })}>
                            Leaner defense
                          </button>
                        )}
                        {options.includes("knock_out") && (
                          <button
                            className="wide minor"
                            onClick={() => {
                              choose("miss");
                              interaction("knock_out");
                            }}
                          >
                            Failed Knock-Out
                          </button>
                        )}
                      </div>
                    ))}
                  <div className="dt-actions">
                    <button
                      className="minor"
                      disabled={!last || game.method === "forfeit"}
                      onClick={() => setReview("undo")}
                    >
                      <RotateCcw /> Undo
                    </button>
                    {!game.winner && (
                      <button className="minor" onClick={() => setReview(paused ? "resume" : "pause")}>
                        {paused ? <Play /> : <Pause />}
                        {paused ? "Resume" : "Pause"}
                      </button>
                    )}
                  </div>
                </>
              )}
            </fieldset>
          )}
        </>
      )}
    </div>
  );
}
function TrophyLabel() {
  return <Crown />;
}
