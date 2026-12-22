import { randomInt, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { applyAction, pinSessionRules, replay, startMatch } from "./scoring";
import type { ActionRequest, Match, MatchSetup, Receipt, SessionRules } from "./scoring";

const id = z.uuid();
export const court = z.enum(["1", "2", "3", "4"]);
const alias = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[^\p{C}]+$/u);
const reason = z.string().trim().min(1).max(500);
const player = z.strictObject({
  alias,
  consent: z.boolean(),
  checkedIn: z.boolean(),
  withdrawn: z.boolean(),
});
const schedule = z
  .strictObject({
    title: z.string().trim().min(1).max(200),
    room: z.string().trim().max(240),
    starts_at: z.iso.datetime({ offset: true }),
    ends_at: z.iso.datetime({ offset: true }),
    audience: z.enum(["all", "restricted", "pending"]),
  })
  .refine((s) => Date.parse(s.ends_at) > Date.parse(s.starts_at), "Check the session times");
const stage = z.strictObject({
  target: z.int().positive(),
  margin: z.int().positive(),
  skunk: z.int().positive(),
  clockMs: z.int().positive().nullable(),
});
const preview = z.strictObject({
  kind: z.literal("preview"),
  link: id,
  schedule,
  courts: z.int().min(1).max(4),
  capacity: z.int().min(2).max(128),
  players: z.array(player).min(2).max(256),
  stages: z.strictObject({ preliminary: stage, final: stage }),
  seeding: z.enum(["manual", "random"]),
  replace: z.boolean(),
});

// The private, pre-draw slot can hold unfinished setup or a reviewed draw.
// Only createDraw issues a confirmation token, games and pinned rules.
const draft = preview.omit({ replace: true }).extend({
  kind: z.literal("saveDraft"),
  schedule: z
    .strictObject({
      ...schedule.shape,
      starts_at: schedule.shape.starts_at.nullable(),
      ends_at: schedule.shape.ends_at.nullable(),
    })
    .refine((s) => !s.starts_at || !s.ends_at || Date.parse(s.ends_at) > Date.parse(s.starts_at)),
  players: z.array(player).max(256),
  paste: z.string().max(16640),
});

const review = {
  matchId: id,
  slots: z.array(z.int().min(1).max(127)).min(1).max(7),
  reason,
  confirmed: z.literal(true),
};
const decision = { ...review, reviewId: id };
export const management = z.strictObject({
  sessionId: id,
  seq: z.int().nonnegative(),
  command: z.discriminatedUnion("kind", [
    draft,
    preview,
    z.strictObject({ kind: z.literal("review"), ...review }),
    z.strictObject({ kind: z.literal("uphold"), ...decision }),
    z.strictObject({ kind: z.literal("correct"), ...decision, winner: id }),
    z.strictObject({ kind: z.literal("replay"), ...decision }),
    z.strictObject({ kind: z.literal("initialize"), token: id }),
    z.strictObject({ kind: z.literal("discard") }),
    z.strictObject({
      kind: z.literal("assign"),
      assignments: z
        .array(z.strictObject({ matchId: id, court: court.nullable() }))
        .min(1)
        .max(4),
    }),
    z.strictObject({ kind: z.literal("start"), matchId: id, opener: z.enum(["A", "B"]) }),
    z.strictObject({ kind: z.literal("forfeit"), matchId: id, winner: id, reason }),
    z.strictObject({ kind: z.literal("freeze"), matchId: id, reason }),
    z.strictObject({ kind: z.literal("reconcile"), matchId: id, reason }),
    z.strictObject({ kind: z.literal("restore"), matchId: id, reason }),
    z.strictObject({ kind: z.literal("sign"), confirmed: z.literal(true) }),
    z.strictObject({ kind: z.literal("broadcast"), enabled: z.boolean() }),
  ]),
});

type Preview = z.infer<typeof preview>;
export type Management = z.infer<typeof management>;
export type Entrant = { id: string; alias: string; consent: boolean };
export type Game = {
  id: string;
  slot: number;
  a: string | null;
  b: string | null;
  court: string | null;
  setup: MatchSetup | null;
  state: Match["state"] | null;
  revision: number;
  winner: string | null;
  method: string | null;
  attempt?: number;
  review_count?: number;
  review?: { id: string; reason: string; actor: string; opened: string } | null;
  manual: boolean;
  supervisor: string | null;
  updated_at: string;
};
type Entry = { attempt?: number; match_id: string; seq: number; recorded_at: string } & (
  | {
      kind:
        | "review"
        | "uphold"
        | "correct"
        | "replay"
        | "start"
        | "forfeit"
        | "freeze"
        | "reconcile"
        | "restore";
      receipt: { winner?: string };
    }
  | { kind: "score"; receipt: Receipt & { paper?: string } }
);
export type Snapshot = {
  session: z.infer<typeof schedule> & {
    submission?: string;
    id: string;
    visibility: string;
    project_deployment_id: string;
  };
  editionName: string;
  editionId: string;
  projectId: string;
  nowMs: number;
  tournament: null | {
    seq: number;
    draw_id: string | null;
    preview: ReturnType<typeof createDraw> | Omit<z.infer<typeof draft>, "link"> | null;
    rules: SessionRules;
    broadcast: boolean;
    venue_mode?: "off" | "auto" | "championship" | "bracket" | "standby";
    hold_seconds?: number;
    signed_at: string | null;
    capacity: number;
    seeding: Preview["seeding"];
  };
  courts: { court: string; referee: string | null; assignment: string | null }[];
  players: Entrant[];
  matches: Game[];
  actions: Entry[];
};

export class Conflict extends Error {}

// Persist this order once for review. A confirmation contains only the token.
export function createDraw(sessionId: string, input: Preview) {
  const { schedule, courts, capacity, seeding, replace } = input;
  const active = input.players.filter((p) => !p.withdrawn);
  if (active.some((p) => !p.checkedIn)) throw new Conflict("Check in or withdraw each player.");
  if (active.length < 2 || active.length > capacity) throw new Conflict("Check field size and capacity.");
  const players = active.map(({ alias, consent }) => ({ id: randomUUID(), alias, consent }));
  const names = players.map((p) => p.alias.normalize("NFKC").replace(/\s+/g, " ").toLowerCase());
  if (new Set(names).size !== names.length) throw new Conflict("Disambiguate duplicate player names.");
  if (seeding === "random") {
    for (let i = players.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [players[i], players[j]] = [players[j], players[i]];
    }
  }
  // Mirror the field on each expansion. The highest seeds get the byes.
  let seeds = [1, 2];
  while (seeds.length < players.length) seeds = seeds.flatMap((n) => [n, seeds.length * 2 + 1 - n]);
  const games = [];
  for (let i = 0; i < seeds.length; i += 2) {
    games.push({ a: players[seeds[i] - 1].id, b: players[seeds[i + 1] - 1]?.id ?? null });
  }
  return {
    token: randomUUID(),
    schedule,
    courts,
    capacity,
    seeding,
    replace,
    players,
    games,
    rules: pinSessionRules(sessionId, input.stages),
  };
}

export function recover(snapshot: Snapshot, game: Game) {
  if (!game.setup || !game.state) throw new Conflict("Match has not started.");
  const actions = snapshot.actions.flatMap((a) =>
    a.match_id === game.id && a.attempt === game.attempt && a.kind === "score" ? [a.receipt] : [],
  );
  const match = replay(game.setup, actions);
  const winner = match.state.position.result?.winner;
  const advancing = winner === "A" ? game.a : winner === "B" ? game.b : null;
  const corrupt = match.history.some(
    (receipt, i) =>
      !isDeepStrictEqual(receipt.effect, actions[i].effect) ||
      receipt.thrower !== actions[i].thrower ||
      !isDeepStrictEqual(receipt.state, actions[i].state),
  );
  if (
    corrupt ||
    !isDeepStrictEqual(match.state, game.state) ||
    game.revision !== match.state.revision ||
    !isDeepStrictEqual(game.setup.rules, snapshot.tournament?.rules) ||
    (game.method !== "forfeit" &&
      (advancing !== game.winner || (match.state.position.result?.method ?? null) !== game.method))
  ) {
    throw new Conflict("Replay mismatch. Hold this court for review.");
  }
  return match;
}

export function verifyResults(snapshot: Snapshot) {
  for (const game of snapshot.matches) {
    if (game.setup) recover(snapshot, game);
    if (game.slot === 1) continue;
    const parent = snapshot.matches.find((g) => g.slot === Math.floor(game.slot / 2));
    if (!parent || (game.slot % 2 ? parent.b : parent.a) !== game.winner) {
      throw new Conflict("Advancement mismatch. Review the bracket.");
    }
  }
}

export function prepareManagement(snapshot: Snapshot, input: Management) {
  const { command } = input;
  if (command.kind === "restore" || command.kind === "sign") verifyResults(snapshot);
  if (command.kind !== "start") return command;
  const game = snapshot.matches.find((g) => g.id === command.matchId);
  if (!game?.court || !snapshot.tournament?.rules) throw new Conflict("Assign a ready court first.");
  const { setup, state } = startMatch({
    sessionId: snapshot.session.id,
    matchId: game.id,
    court: game.court,
    stage: game.slot === 1 ? "final" : "preliminary",
    rules: snapshot.tournament.rules,
    startedAtMs: snapshot.nowMs,
    opener: command.opener,
  });
  return { ...command, initial: { setup, state } };
}

// Only accept the R2 command inside the envelope. R2 parses the exact nested
// observation before replay/acceptance. The actor and clock never come from it.
export const scoreInput = z.strictObject({
  sessionId: id,
  matchId: id,
  court,
  assignment: id,
  id: z.string().trim().min(1).max(200),
  expectedRevision: z.int().nonnegative(),
  rulesVersion: z.literal("1.2"),
  rulesHash: z.string().length(64),
  command: z.custom<ActionRequest["command"]>((v) => !!v && typeof v === "object"),
  paper: reason.optional(),
});

export function prepareScore(snapshot: Snapshot, actor: string, input: z.infer<typeof scoreInput>) {
  const { assignment, paper, ...request } = input;
  const grant = snapshot.courts.find((c) => c.court === request.court);
  const game = snapshot.matches.find((g) => g.id === request.matchId);
  if (!game || game.court !== request.court || grant?.assignment !== assignment || grant.referee !== actor) {
    throw new Conflict("Refresh court assignment.");
  }
  if (game.review_count || game.method === "ruling") throw new Conflict("Result under supervisor control.");
  if (
    game.attempt &&
    snapshot.actions.some(
      (a) =>
        a.match_id === game.id &&
        a.kind === "score" &&
        a.attempt !== game.attempt &&
        a.receipt.request.id === request.id,
    )
  ) {
    throw new Conflict("Request belongs to a superseded attempt.");
  }
  const parent = snapshot.matches.find((g) => g.slot === Math.floor(game.slot / 2));
  const evidence = {
    actorId: actor,
    assignedRefereeId: grant.referee,
    atMs: snapshot.nowMs,
    downstreamStarted: Boolean(parent?.setup || parent?.winner),
  };
  const match = recover(snapshot, game);
  const { receipt } = applyAction(match, { ...request, refereeId: actor }, evidence);
  return {
    p_session: snapshot.session.id,
    p_actor: actor,
    p_assignment: assignment,
    p_receipt: receipt,
    p_paper: paper ?? null,
  };
}

// Only the review RPC grants this operator clock authority. It cannot use a
// supervisor receipt for a throw, undo or resume. No referee identity is borrowed.
export function prepareReview(
  s: Snapshot,
  actor: string,
  command: Extract<Management["command"], { slots: number[] }>,
) {
  if (s.tournament?.signed_at || !s.tournament?.rules) throw new Conflict("Results are locked.");
  const root = s.matches.find((m) => m.id === command.matchId);
  const slots: number[] = [];
  for (let i = root?.slot ?? 0; i; i = Math.floor(i / 2)) slots.push(i);
  if (!root || !isDeepStrictEqual(slots, command.slots)) throw new Conflict("Refresh the impact preview.");
  verifyResults(s);
  if (command.kind !== "review") {
    if (command.reviewId !== root.review?.id) throw new Conflict("Refresh this review.");
    return command;
  }
  const pauses: Record<string, Receipt & { supervised: true }> = {};
  for (const m of s.matches) {
    if (!slots.includes(m.slot) || !m.setup || m.winner || m.state?.clock.paused) continue;
    const { receipt } = applyAction(
      recover(s, m),
      {
        id: randomUUID(),
        court: m.setup.court,
        sessionId: s.session.id,
        matchId: m.id,
        expectedRevision: m.revision,
        refereeId: actor,
        rulesVersion: s.tournament.rules.version,
        rulesHash: s.tournament.rules.hash,
        command: { kind: "pause", reason: "Supervisor review" },
      },
      { actorId: actor, assignedRefereeId: actor, atMs: s.nowMs, downstreamStarted: false },
    );
    pauses[m.id] = { ...receipt, supervised: true };
  }
  return { ...command, pauses };
}
