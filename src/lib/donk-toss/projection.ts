import type { Game, Snapshot } from "./tournament";
import type { Observation, Player, Receipt } from "./scoring";

// Never spread a private observation, action, setup or state into the public API.
function landing(toss: Observation) {
  if (toss.kind === "feet" || toss.kind === "snout") {
    return { kind: toss.kind, hex: !!toss.hex, style: !!toss.style };
  }
  return { kind: toss.kind };
}
function outcome(toss: Observation) {
  if (toss.kind === "leaner") return { kind: toss.kind, landing: landing(toss.landing) };
  if (toss.kind === "knock_out")
    return {
      kind: toss.kind,
      landing: landing(toss.landing),
      displaced: toss.firstFinal ? landing(toss.firstFinal) : null,
    };
  return landing(toss);
}
const sideId = (game: Game, side: Player) => (side === "A" ? game.a : game.b);
const score = (state: Receipt["state"] | null) =>
  state ? { A: state.position.score.A, B: state.position.score.B } : null;

function gameStatus(game: Game) {
  if (game.review_count) return "review";
  if (game.manual) return "manual";
  if (game.winner) return "complete";
  if (game.state?.clock.paused) return "paused";
  if (game.state) return "live";
  if (game.court) return "assigned";
  return game.a && game.b ? "ready" : "waiting";
}

export function refereeSnapshot(s: Snapshot, court: string) {
  const grant = s.courts.find((c) => c.court === court);
  const games = s.matches.filter((m) => m.court === court);
  const game =
    games.find((m) => !m.winner || m.manual) ??
    games.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0];
  if (!grant || !s.tournament?.rules) return null;
  const alias = (id: string | null) => s.players.find((p) => p.id === id)?.alias;
  const actions = s.actions.filter((a) => a.match_id === game?.id && a.attempt === game?.attempt);
  return {
    sessionId: s.session.id,
    title: s.session.title,
    court,
    assignment: grant.assignment,
    rules: s.tournament.rules,
    nowMs: s.nowMs,
    seq: s.tournament.seq,
    signed: !!s.tournament.signed_at,
    game: game
      ? {
          id: game.id,
          A: alias(game.a),
          B: alias(game.b),
          status: gameStatus(game),
          slot: game.slot,
          attempt: game.attempt ?? 0,
          stage: game.setup?.stage,
          paperOpen: !!game.supervisor && game.supervisor !== grant.referee,
          revision: game.revision,
          state: game.state,
          winner: game.review_count ? undefined : alias(game.winner),
          method: game.method,
          actions: actions.flatMap((a) =>
            a.kind === "score"
              ? [
                  {
                    id: a.receipt.request.id,
                    kind: a.receipt.request.command.kind,
                    target:
                      a.receipt.request.command.kind === "undo"
                        ? a.receipt.request.command.targetId
                        : undefined,
                    revision: a.receipt.state.revision,
                  },
                ]
              : [],
          ),
        }
      : null,
  };
}

export type Window = { court?: string; matchId?: string; after?: number; before?: number; limit?: number };

// Input must come from the publication-gated database snapshot in this request.
// One *accepted action* can explain several moments (throw, round, advance).
export function publicProjection(s: Snapshot, window: Window = {}) {
  const t = s.tournament;
  if (!t?.broadcast || !t.draw_id || s.session.audience !== "all" || s.session.visibility !== "public")
    return null;
  return scoreboard(s, window);
}

// Called only after the operator RPC has rechecked actor and deployment scope.
// Venue approval cannot be passed to publicProjection by a caller.
export function venueProjection(s: Snapshot) {
  const t = s.tournament;
  if (
    !t?.draw_id ||
    !t.venue_mode ||
    t.venue_mode === "off" ||
    s.session.submission !== "accepted" ||
    !s.session.starts_at ||
    !["all", "restricted"].includes(s.session.audience)
  )
    return null;
  return { ...scoreboard(s, {}), mode: t.venue_mode, hold: t.hold_seconds ?? 6 };
}

function scoreboard(s: Snapshot, window: Window) {
  const t = s.tournament!;
  const label = new Map(s.players.map((p, i) => [p.id, p.consent ? p.alias : "Seed " + (i + 1)]));
  const name = (id: string | null) => (id ? label.get(id) : null);
  const byId = new Map(s.matches.map((m) => [m.id, m]));
  const final = s.matches.find((m) => m.slot === 1)!;
  const champion = final.review_count ? null : final.winner;
  const runner = champion ? (champion === final.a ? final.b : final.a) : null;
  const matches = s.matches.map((m) => {
    const turn = m.state?.position.turn;
    const clock = m.state?.clock;
    return {
      id: m.id,
      slot: m.slot,
      feeds: m.slot === 1 ? null : Math.floor(m.slot / 2),
      A: name(m.a),
      B: name(m.b),
      court: m.court,
      status: gameStatus(m),
      revision: m.revision,
      score: score(m.state),
      winner: m.review_count ? null : name(m.winner),
      method: m.review_count ? null : m.method,
      reviewLive: !!(m.review_count && m.setup && !m.winner),
      updatedAt: m.updated_at,
      round: m.state?.position.round,
      phase: m.winner ? "complete" : m.state?.position.phase,
      turn:
        turn && !m.winner
          ? {
              kind: turn.kind,
              player: turn.player,
              mat: turn.kind === "farewell_pending" ? turn.mat : undefined,
              first: turn.kind === "second_throw" ? landing(turn.first) : undefined,
            }
          : null,
      clock: clock
        ? {
            asOfMs: clock.asOfMs,
            elapsedMs: clock.elapsedMs,
            paused: clock.paused,
            expired: clock.expired,
            limitMs: t.rules.stages[m.slot === 1 ? "final" : "preliminary"].clockMs,
          }
        : null,
    };
  });

  const receiptIds = new Map<string, number>();
  const previous = new Map<string, Receipt["state"]>();
  const plays = s.actions
    .filter((a) => a.attempt === byId.get(a.match_id)?.attempt)
    .map((row) => {
      const game = byId.get(row.match_id)!;
      const common = {
        id: s.session.id + "/" + row.seq,
        seq: row.seq,
        matchId: game.id,
        court: game.court,
        at: row.recorded_at,
        slot: game.slot,
      };
      if (row.kind !== "score") {
        return {
          ...common,
          kind: row.kind,
          opener: row.kind === "start" ? game.setup?.opener : undefined,
          advances: row.kind === "forfeit" ? name(game.winner) : undefined,
        };
      }
      const { request, effect, state, thrower } = row.receipt;
      const before = previous.get(game.id);
      previous.set(game.id, state);
      receiptIds.set(game.id + "/" + request.id, row.seq);
      const { command } = request;
      const result = state.position.result;
      const winner = result ? name(sideId(game, result.winner)) : null;
      return {
        ...common,
        kind: command.kind === "undo" ? "correction" : command.kind,
        corrects: command.kind === "undo" ? receiptIds.get(game.id + "/" + command.targetId) : undefined,
        revision: state.revision,
        round: before?.position.round ?? 1,
        player: thrower ? name(sideId(game, thrower)) : null,
        observation: command.kind === "toss" ? outcome(command.observation) : undefined,
        resolution: effect.kind,
        provisional: effect.kind === "provisional" ? effect.value : undefined,
        net: effect.kind === "round" ? { points: effect.award, side: effect.scorer } : undefined,
        score: score(state),
        overtime: state.position.phase === "overtime",
        winner,
        method: result?.method,
        advances: game.slot > 1 ? winner : undefined,
      };
    })
    .filter(
      (p) =>
        (!window.court || p.court === window.court) &&
        (!window.matchId || p.matchId === window.matchId) &&
        p.seq > (window.after ?? 0) &&
        p.seq < (window.before ?? Infinity),
    );
  const limit = window.limit ?? 50;
  const items = window.after === undefined ? plays.slice(-limit) : plays.slice(0, limit);
  return {
    sessionId: s.session.id,
    title: s.session.title,
    edition: s.editionName,
    stages: t.rules.stages,
    mode: "auto" as "auto" | "championship" | "bracket" | "standby",
    hold: 6,
    projectId: s.projectId,
    linkId: s.session.project_deployment_id,
    editionId: s.editionId,
    seq: t.seq,
    asOfMs: s.nowMs,
    finalized: !!t.signed_at,
    historyVersion: s.matches.reduce((sum, m) => sum + (m.attempt ?? 0), 0),
    status: final.review_count
      ? "under review"
      : s.matches.some((m) => m.manual)
        ? "stale"
        : champion
          ? "complete"
          : s.matches.some((m) => m.setup)
            ? "live"
            : "ready",
    courts: s.courts.map((c) => c.court).sort((a, b) => Number(a) - Number(b)),
    matches,
    champion: name(champion),
    runnerUp: name(runner),
    feed: { items, hasMore: plays.length > limit },
  };
}

export type Board = NonNullable<ReturnType<typeof publicProjection>>;
export type BoardGame = Board["matches"][number];
export type Play = Board["feed"]["items"][number];
export type RemoteState = NonNullable<ReturnType<typeof refereeSnapshot>>;
