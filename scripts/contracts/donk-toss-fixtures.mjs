import assert from "node:assert/strict";
import "./offline.mjs";
export const { applyAction, pinSessionRules, startMatch, replay, permittedOutcomes } =
  await import("@/lib/donk-toss/scoring");

export const F = { kind: "feet" }, N = { kind: "snout" }, M = { kind: "miss" };
export const FH = { ...F, hex: true }, NH = { ...N, hex: true };
export const FHS = { ...FH, style: true }, NHS = { ...NH, style: true };
export const I = { kind: "immaculate" }, D = { kind: "sitting" }, defense = { kind: "leaner_defense" };
export const lean = landing => ({ kind: "leaner", landing });
export const knock = (landing, firstFinal) =>
  firstFinal ? { kind: "knock_out", landing, firstFinal } : { kind: "knock_out", landing };

export function game(opener = "A", stage = "preliminary", rules = pinSessionRules("session-one")) {
  return startMatch({
    rules, sessionId: rules.sessionId, matchId: "match-1", court: "court-1", startedAtMs: 0, opener, stage,
  });
}

export function request({ setup, state }, command) {
  return {
    sessionId: setup.sessionId, matchId: setup.matchId, court: setup.court,
    refereeId: "ref-1", id: "action-" + state.revision, expectedRevision: state.revision,
    rulesHash: setup.rules.hash, rulesVersion: setup.rules.version, command,
  };
}
export const evidence = atMs => ({ atMs, actorId: "ref-1", assignedRefereeId: "ref-1", downstreamStarted: false });
export const toss = observation => ({ kind: "toss", observation, confirmed: true });
export const last = match => match.history.at(-1);
export function act(match, command, atMs = match.state.clock.asOfMs + 1) {
  return applyAction(match, request(match, command), evidence(atMs)).match;
}
export const play = (match, ...throws) => throws.reduce((m, t) => act(m, toss(t)), match);
export const expire = (match, atMs = 300_000) => act(match, { kind: "expire", confirmed: true }, atMs);
export const undo = (match, targetId = last(match).request.id) =>
  act(match, { kind: "undo", targetId, reason: "Ruling correction" });

export function checkReplay(match, fixture) {
  const log = match.history.map(({ request, evidence }) => ({ request, evidence }));
  const saved = JSON.parse(JSON.stringify({ setup: match.setup, log }));
  const actual = fixture
    ? saved.log.reduce((m, { request, evidence }) => applyAction(m, request, evidence).match, fixture)
    : replay(saved.setup, saved.log);
  assert.deepEqual(actual, match);
}
