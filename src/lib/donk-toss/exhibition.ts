// Isolated rehearsal. No database, Auth, provider or live scoring imports.
import { z } from "zod";
import { applyAction, pinSessionRules, startMatch } from "./scoring";
import type { ActionRequest, Match, Observation } from "./scoring";
import { publicProjection, refereeSnapshot } from "./projection";
import type { Game, Snapshot } from "./tournament";

const action = z.strictObject({
  id: z.string().min(1).max(80),
  court: z.int().min(1).max(4),
  elapsed: z.int().min(0).max(86400000),
  command: z.custom<ActionRequest["command"]>((v) => !!v && typeof v === "object"),
});
export const demoSchema = z.strictObject({
  count: z.int().min(1).max(4),
  size: z.union([z.literal(16), z.literal(32)]),
  scene: z.enum(["arena", "bracket", "final", "skunk", "overtime", "idle"]),
  elapsed: z.int().min(0).max(86400000),
  actions: z.array(action).max(120),
});
export type Demo = z.infer<typeof demoSchema>;
const names = [
  "Rook",
  "Vesper",
  "Mochi",
  "Bandit",
  "Koda",
  "Pixel",
  "Fen",
  "Blaze",
  "Ash",
  "Nova",
  "Pip",
  "Echo",
  "Scout",
  "Rune",
  "Jet",
  "Kitsune",
  "Dax",
  "Mars",
  "Atlas",
  "Tofu",
  "Aster",
  "Pike",
  "Fable",
  "Storm",
  "Ziggy",
  "Ori",
  "Riley",
  "Maple",
  "Dash",
  "Sable",
  "Kite",
  "Jinx",
];
const F = { kind: "feet" } as const,
  M = { kind: "miss" } as const,
  N = { kind: "snout" } as const;
const four = { ...F, hex: true },
  five = { ...four, style: true },
  six = { ...N, hex: true };
const openers: Observation[][] = [
  [five, M, M, five, M, N],
  [N, M, M, six],
  [six, M, M, four],
  [four, M, M, N, M, F],
];

export function exhibition(d: Demo) {
  const epoch = Date.UTC(2027, 0, 1, 20);
  const sid = "synthetic";
  const rules = pinSessionRules(sid);
  const players = names.slice(0, d.size).map((alias, i) => ({ id: "p" + i, alias, consent: true }));
  const matches: Game[] = Array.from({ length: d.size - 1 }, (_, i) => {
    const slot = i + 1,
      seed = 2 * slot - d.size;
    return {
      id: "m" + slot,
      slot,
      a: players[seed]?.id ?? null,
      b: players[seed + 1]?.id ?? null,
      court: null,
      state: null,
      setup: null,
      winner: null,
      method: null,
      revision: 0,
      manual: false,
      supervisor: null,
      updated_at: new Date(epoch).toISOString(),
    };
  });
  const actions: Snapshot["actions"] = [];
  const games = new Map<number, Match>();
  const active = new Map<number, Game>();
  const start = (game: Game, court: number, offset: number) => {
    const match = startMatch({
      sessionId: sid,
      court: String(court),
      matchId: game.id,
      rules,
      stage: game.slot === 1 ? "final" : "preliminary",
      opener: "A",
      startedAtMs: epoch - offset,
    });
    Object.assign(game, { setup: match.setup, state: match.state, court: String(court) });
    active.set(court, game);
    games.set(court, match);
    actions.push({
      kind: "start",
      match_id: game.id,
      seq: actions.length + 1,
      recorded_at: new Date(epoch - offset).toISOString(),
      receipt: {},
    });
  };
  const play = (
    court: number,
    command: ActionRequest["command"],
    atMs: number,
    id = "seed-" + actions.length,
  ) => {
    const game = active.get(court),
      match = games.get(court);
    if (!game || !match) throw new Error("Idle court");
    const next = applyAction(
      match,
      {
        id,
        court: String(court),
        sessionId: sid,
        matchId: game.id,
        expectedRevision: match.state.revision,
        refereeId: "demo",
        rulesVersion: rules.version,
        rulesHash: rules.hash,
        command,
      },
      { atMs, assignedRefereeId: "demo", actorId: "demo", downstreamStarted: false },
    );
    if (next.duplicate) throw new Error("Duplicate input");
    games.set(court, next.match);
    const { state } = next.receipt,
      result = state.position.result;
    const time = new Date(atMs).toISOString();
    Object.assign(game, {
      state,
      revision: state.revision,
      updated_at: time,
      method: result?.method ?? null,
      winner: result ? (result.winner === "A" ? game.a : game.b) : null,
    });
    if (game.slot > 1) matches[Math.floor(game.slot / 2) - 1][game.slot % 2 ? "b" : "a"] = game.winner;
    actions.push({
      kind: "score",
      match_id: game.id,
      seq: actions.length + 1,
      recorded_at: time,
      receipt: next.receipt,
    });
  };
  const toss = (observation: Observation) => ({ kind: "toss" as const, observation, confirmed: true });
  if (d.scene === "final") {
    for (let n = matches.length; n > 1; n--) {
      const offset = 400000 + n * 1000;
      start(matches[n - 1], (n % d.count) + 1, offset);
      play((n % d.count) + 1, toss({ kind: "sitting" }), epoch - offset + 10);
    }
    active.clear();
    games.clear();
    start(matches[0], 1, 120000);
    [six, M, M, six, six, M, M, { ...six, style: true }].forEach((v, i) => play(1, toss(v), epoch - 100 + i));
  } else if (d.scene !== "bracket") {
    for (let c = 1; c <= d.count; c++) {
      if (d.scene === "idle" && c === 2) continue;
      const offset = d.scene === "overtime" ? 300000 : [111000, 58000, 155000, 74000][c - 1];
      start(matches[d.size / 2 + c - 2], c, offset);
    }
    for (const [court] of active) {
      const sequence =
        d.scene === "skunk" ? [five, M] : d.scene === "overtime" ? [four, M, M, four] : openers[court - 1];
      sequence.forEach((v, i) => play(court, toss(v), epoch - 100 + court * 10 + i));
      if (d.scene === "overtime") play(court, { kind: "expire", confirmed: true }, epoch);
    }
  }
  for (const a of d.actions) {
    if (a.elapsed > d.elapsed) throw new Error("Invalid demo time");
    play(a.court, a.command, epoch + a.elapsed, a.id);
  }
  const s: Snapshot = {
    session: {
      id: sid,
      title: "Midnight Open",
      project_deployment_id: "example",
      visibility: "public",
      submission: "accepted",
      audience: "all",
      room: "Exhibition Hall",
      starts_at: new Date(epoch).toISOString(),
      ends_at: new Date(epoch + 3600000).toISOString(),
    },
    nowMs: epoch + d.elapsed,
    editionName: "Exhibition Series",
    editionId: "demo-edition",
    projectId: "demo-project",
    tournament: {
      seq: actions.length,
      draw_id: "draw",
      preview: null,
      capacity: d.size,
      seeding: "manual",
      broadcast: true,
      rules,
      signed_at: null,
    },
    players,
    matches,
    actions,
    courts: Array.from({ length: d.count }, (_, i) => ({
      court: String(i + 1),
      referee: "demo",
      assignment: "demo",
    })),
  };
  const board = publicProjection(s, { limit: 100 })!;
  if (d.scene === "final") board.mode = "championship";
  return { board, remotes: s.courts.map((c) => refereeSnapshot(s, c.court)!), last: actions.at(-1)?.receipt };
}
