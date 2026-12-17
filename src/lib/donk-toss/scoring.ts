import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { freeze, identifier, player, RULES_VERSION, sessionRules, stage } from "./rules";
import { expireAtBoundary, firstRound, observation, resolveToss } from "./round";
import type { Player } from "./rules";
import type { Position, TossEffect } from "./round";

export { pinSessionRules, RULES_VERSION } from "./rules";
export { permittedOutcomes } from "./round";
export type { Player, SessionRules } from "./rules";
export type { Observation, Position, TossEffect } from "./round";

const timestamp = z.int().nonnegative();
const scope = { sessionId: identifier, court: identifier, matchId: identifier };
const setupSchema = z.strictObject({
  ...scope, stage, opener: player, startedAtMs: timestamp, rules: sessionRules,
});
const reason = z.string().trim().min(1).max(500);
const confirmed = z.boolean().optional();
const requestSchema = z.strictObject({
  ...scope, id: identifier, refereeId: identifier, expectedRevision: z.int().nonnegative(),
  rulesVersion: z.literal(RULES_VERSION), rulesHash: identifier,
  command: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("toss"), observation, confirmed }),
    z.strictObject({ kind: z.literal("expire"), confirmed }),
    z.strictObject({ kind: z.literal("pause"), reason }),
    z.strictObject({ kind: z.literal("resume"), reason }),
    z.strictObject({ kind: z.literal("undo"), targetId: identifier, reason }),
  ]),
});

// Supplied by the authority, never taken from the referee's request.
const evidenceSchema = z.strictObject({
  atMs: timestamp, actorId: identifier, assignedRefereeId: identifier, downstreamStarted: z.boolean(),
});
export type MatchSetup = z.input<typeof setupSchema>;
export type ActionRequest = z.input<typeof requestSchema>;
export type Evidence = z.input<typeof evidenceSchema>;
export type RecordedAction = Readonly<{ request: ActionRequest; evidence: Evidence }>;
type Clock = Readonly<{ asOfMs: number; elapsedMs: number; paused: boolean; expired: boolean }>;
type State = Readonly<{ revision: number; position: Position; clock: Clock }>;
export type Receipt = RecordedAction & Readonly<{
  thrower: Player | null;
  effect: TossEffect | { kind: "expire" | "pause" | "resume" | "undo" };
  state: State;
}>;
export type Match = Readonly<{ setup: MatchSetup; state: State; history: readonly Receipt[] }>;

export function startMatch(input: MatchSetup): Match {
  const setup = setupSchema.parse(input);
  if (setup.sessionId !== setup.rules.sessionId) throw new Error("Wrong session rules");
  const clock = { asOfMs: setup.startedAtMs, elapsedMs: 0, paused: false, expired: false };
  return freeze({
    setup, state: { revision: 0, position: firstRound(setup.opener), clock }, history: [],
  });
}

// Restore the position immediately before the latest uncompensated toss. Leave
// every receipt in the log and keep elapsed time, including any pause history.
function undoToss(match: Match, targetId: string): Position {
  const undone = new Set<string>();
  for (let i = match.history.length - 1; i >= 0; i--) {
    const { id, command } = match.history[i].request;
    if (command.kind === "undo") undone.add(command.targetId);
    if (command.kind !== "toss" || undone.has(id)) continue;
    if (id !== targetId) break;
    return i === 0 ? firstRound(match.setup.opener) : match.history[i - 1].state.position;
  }
  throw new Error("Undo must target the latest active toss");
}

type Transition = { position: Position; clock: Clock; effect: Receipt["effect"] };

function advance(match: Match, { command }: ActionRequest, atMs: number): Transition {
  const { setup, state } = match;
  const { position, clock: prior } = state;
  const rules = setup.rules.stages[setup.stage];
  if (atMs < prior.asOfMs) throw new Error("Clock evidence out of order");
  const elapsedMs = prior.elapsedMs + (prior.paused ? 0 : atMs - prior.asOfMs);
  const clock = { ...prior, elapsedMs, asOfMs: atMs };
  const due = rules.clockMs !== null && elapsedMs >= rules.clockMs;
  if (command.kind === "undo") {
    const restored = undoToss(match, command.targetId);
    // Reopening a regulation boundary requires adjudicating elapsed time
    // there before the next toss, even if expiry was logged mid-round.
    if (restored.phase === "regulation" && restored.turn.kind === "first_throw") clock.expired = false;
    return { position: restored, clock, effect: { kind: "undo" } };
  }
  if (position.phase === "complete") throw new Error("Match complete");
  if (command.kind === "pause" || command.kind === "resume") {
    const paused = command.kind === "pause";
    if (prior.paused === paused) throw new Error("Invalid clock transition");
    return { position, clock: { ...clock, paused }, effect: { kind: command.kind } };
  }
  if (prior.paused) throw new Error("Match paused");
  const betweenRounds = position.turn.kind === "first_throw";
  if (command.kind === "expire") {
    if (!due || prior.expired) throw new Error("Clock expiry unavailable");
    return {
      position: betweenRounds ? expireAtBoundary(position) : position,
      clock: { ...clock, expired: true }, effect: { kind: "expire" },
    };
  }
  if (due && position.phase === "regulation" && betweenRounds) {
    throw new Error("Resolve clock expiry before another round");
  }
  return {
    ...resolveToss(position, rules, command.observation, due),
    clock: { ...clock, expired: due },
  };
}

export function applyAction(match: Match, input: ActionRequest, authority: Evidence) {
  const request = requestSchema.parse(input);
  const evidence = evidenceSchema.parse(authority);
  const { setup, state, history } = match;
  if (request.sessionId !== setup.sessionId || request.matchId !== setup.matchId ||
      request.court !== setup.court || request.refereeId !== evidence.actorId ||
      evidence.actorId !== evidence.assignedRefereeId) {
    throw new Error("Wrong match scope or referee");
  }
  if (request.rulesHash !== setup.rules.hash) throw new Error("Rules hash mismatch");

  const prior = history.find(entry => entry.request.id === request.id);
  if (prior) {
    if (!isDeepStrictEqual(prior.request, request)) throw new Error("Conflicting action ID");
    return { match, receipt: prior, duplicate: true };
  }
  if (request.expectedRevision !== state.revision) throw new Error("Stale match revision");
  if (evidence.downstreamStarted) throw new Error("Result locked for supervisor review");

  const { position, clock, effect } = advance(match, request, evidence.atMs);
  const { command } = request;
  if (position.phase === "complete" && (!("confirmed" in command) || !command.confirmed)) {
    throw new Error("Terminal confirmation required");
  }
  const next = { revision: state.revision + 1, position, clock };
  const thrower = command.kind === "toss" ? state.position.turn?.player ?? null : null;
  const receipt = freeze({ request, evidence, thrower, effect, state: next });
  const updated = freeze({ setup, state: next, history: [...history, receipt] });
  return { match: updated, receipt, duplicate: false };
}

// Only the approved setup and ordered inputs are trusted. Never read back a
// projected score, an actor-selected turn, a stored winner or a client timer.
export function replay(setup: MatchSetup, actions: readonly RecordedAction[]): Match {
  return actions.reduce((match, { request, evidence }) => {
    const result = applyAction(match, request, evidence);
    if (result.duplicate) throw new Error("Duplicate receipt in accepted log");
    return result.match;
  }, startMatch(setup));
}
