import test from "node:test";
import assert from "node:assert/strict";
import {
  F, N, M, FH, NH, FHS, NHS, I, D, defense, lean, knock,
  game, play, expire, last, undo, applyAction, evidence, toss, checkReplay,
} from "./donk-toss-fixtures.mjs";

// Build the PRD's nonzero starting scores with committed rounds. Positive
// entries award A, negative entries award B. Each prefix ends on its opener.
const prefixes = {
  "4:2": [-2, 4], "9:8": [4, -4, -4, 5], "9:10": [4, -5, -5, 5],
  "10:10": [5, -5, -5, 5], "5:0": [5], "13:12": [6, -6, -6, 7],
  "6:4": [-4, 6], "5:3": [-3, 5], "4:4": [-4, 4], "1:1": [-1, 1], "2:1": [-1, 2],
};
function start(a, b, opener = "A", stage = "preliminary") {
  let match = game(opener, stage);
  if (a === 0 && b > 0) {
    // S21 and S41 explicitly put A on throw despite B scoring every point.
    // Supply only this test precondition, never an editable score input.
    const position = { ...match.state.position, score: { A: a, B: b } };
    return { ...match, state: { ...match.state, position } };
  }
  const prefix = opener === "A" ? prefixes[a + ":" + b] : prefixes[b + ":" + a].map(n => -n);
  for (const delta of prefix) {
    const points = Math.abs(delta);
    const high = [null, N, F, N, FH, FHS, NH, NHS][points];
    const low = points === 1 ? F : M;
    match = match.state.position.opener === (delta > 0 ? "A" : "B")
      ? play(match, high, low) : play(match, low, high);
  }
  next(match, a, b, opener);
  return match;
}

function next(match, A, B, opener, phase = "regulation") {
  const p = match.state.position;
  assert.deepEqual(p.score, { A, B });
  assert.equal(p.phase, phase);
  assert.equal(p.result, null);
  assert.equal(p.opener, opener);
  assert.deepEqual(p.turn, { kind: "first_throw", player: opener });
  checkReplay(match);
}

function win(match, A, B, winner, method, fixture) {
  const p = match.state.position;
  assert.deepEqual(p.score, { A, B });
  assert.equal(p.phase, "complete");
  assert.deepEqual(p.result, { winner, method });
  assert.equal(p.turn, null);
  assert.throws(() => play(match, M), /Match complete/);
  checkReplay(match, fixture);
}

function values(match, beforeA, beforeB, afterA, afterB) {
  const effect = last(match).effect;
  assert.equal(effect.kind, "round");
  assert.deepEqual(effect.original, { A: beforeA, B: beforeB });
  assert.deepEqual(effect.adjusted, { A: afterA, B: afterB });
}

const occupied = () => play(start(6, 4), I);
const cleared = () => play(start(6, 4), F, I);
function pending(match, attacker, player, mat) {
  const p = match.state.position;
  assert.deepEqual(p.turn, { kind: "farewell_pending", attacker, player, mat });
  assert.deepEqual(p.score, { A: 6, B: 4 });
  assert.equal(p.result, null);
  checkReplay(match);
}

test("S01 higher toss scores net and takes the opener", () => next(play(game(), F, N), 0, 1, "B"));
test("S02 equal tosses preserve score and order", () => next(play(start(4, 2), F, F), 4, 2, "A"));
test("S03 two misses preserve order", () => next(play(game(), M, M), 0, 0, "A"));
test("S04 feet with hex then style", () => {
  const match = play(game(), FHS, N);
  values(match, 5, 3, 5, 3);
  next(match, 2, 0, "A");
});
test("S05 snout with hex then style scores only the difference once", () => {
  const first = play(game(), NHS);
  assert.deepEqual(last(first).effect, { kind: "provisional", value: 7 });
  assert.deepEqual(first.state.position.score, { A: 0, B: 0 });
  const match = play(first, F);
  values(match, 7, 2, 7, 2);
  next(match, 5, 0, "A");
});
test("S06 miss rejects both modifiers", () => {
  const match = game();
  for (const extra of [{ hex: true }, { style: true }, { hex: true, style: true }]) {
    assert.throws(() => play(match, { ...M, ...extra }), { name: "ZodError" });
  }
  next(match, 0, 0, "A");
});
test("S07 reach target with margin", () => win(play(start(9, 8), F, M), 11, 8, "A", "target"));
test("S08 one-point lead is insufficient", () => next(play(start(9, 10), F, M), 11, 10, "A"));
test("S09 go beyond target with margin", () => win(play(start(10, 10), N, M), 13, 10, "A", "target"));
test("S10 exact skunk", () => win(play(start(5, 0), F, M), 7, 0, "A", "skunk"));
test("S11 exceed skunk threshold", () => win(play(start(5, 0), N, M), 8, 0, "A", "skunk"));
test("S12 final uses fifteen", () => win(play(start(13, 12, "A", "final"), F, M), 15, 12, "A", "target"));
test("S13 opening Immaculate leaves mat occupied", () => pending(occupied(), "A", "B", "occupied"));
test("S14 Immaculate defense ends the exchange", () => next(play(occupied(), I), 6, 4, "A"));
test("S15 defensive Leaner awards no theft", () => next(play(occupied(), defense), 6, 4, "A"));
test("S16 ordinary response or miss loses to opening Immaculate", () => {
  for (const reply of [F, NHS, M]) win(play(occupied(), reply), 6, 4, "A", "immaculate");
});
test("S17 second Immaculate clears the mat and discards provisional points", () =>
  pending(cleared(), "B", "A", "clear"));
test("S18 extra Immaculate defense restores original opener", () => next(play(cleared(), I), 6, 4, "A"));
test("S19 ordinary response or miss loses to second Immaculate", () => {
  for (const reply of [M, N, FHS]) win(play(cleared(), reply), 6, 4, "B", "immaculate");
});
test("S20 no Leaner or Knock-Out with the mat clear", () => {
  const match = cleared();
  const prior = structuredClone(match);
  for (const reply of [defense, lean(N), knock(F, F)]) {
    assert.throws(() => play(match, reply), /Invalid Farewell/);
  }
  assert.deepEqual(match, prior);
});
test("S21 Sitting wins from behind", () => {
  const fixture = start(0, 6);
  win(play(fixture, D), 0, 6, "A", "sitting", fixture);
});
test("S22 Sitting wins on occupied Farewell", () => win(play(occupied(), D), 6, 4, "B", "sitting"));
test("S23 Sitting wins on cleared Farewell", () => win(play(cleared(), D), 6, 4, "A", "sitting"));
test("S24 expiry between rounds awards the lead", () => win(expire(start(5, 3)), 5, 3, "A", "time"));
test("S25 expiry after first throw requires round completion", () => {
  const match = expire(play(start(4, 4), F));
  assert.deepEqual(match.state.position.turn, { kind: "second_throw", player: "B", first: F });
  win(play(match, M), 6, 4, "A", "time");
});
test("S26 net one wins overtime", () => {
  const match = expire(play(start(4, 4), F, F));
  next(match, 4, 4, "A", "overtime");
  win(play(match, N, F), 5, 4, "A", "overtime");
});
test("S27 tied overtime round repeats", () => next(play(expire(game()), F, F), 0, 0, "A", "overtime"));
test("S28 expiry protects Farewell then resolves restored lead", () => {
  const match = expire(occupied());
  pending(match, "A", "B", "occupied");
  win(play(match, I), 6, 4, "A", "time");
});
test("S29 Leaner adds both ordinary throws", () => {
  const match = play(start(1, 1), N, lean(F));
  values(match, 3, 2, 0, 5);
  next(match, 1, 6, "B");
});
test("S30 successful Knock-Out can cancel", () => {
  const match = play(start(1, 1), N, knock(F, F));
  values(match, 3, 2, 2, 2);
  next(match, 1, 1, "A");
});
test("S31 compensating undo restores ordinary turns, attacks and responses", () => {
  const base = start(6, 4);
  for (const [before, observation] of [
    [base, F], [play(base, F), N], [base, I], [play(base, F), I],
    [occupied(), defense], [cleared(), I], [occupied(), M], [cleared(), D],
  ]) {
    const accepted = play(before, observation);
    const corrected = undo(accepted);
    assert.deepEqual(corrected.state.position, before.state.position);
    assert.equal(corrected.state.revision, before.state.revision + 2);
    assert.equal(corrected.history.at(-2), last(accepted));
    assert.equal(last(corrected).request.command.targetId, last(accepted).request.id);
    checkReplay(corrected);
  }
});
test("S32 retransmission returns prior receipt even after later actions", () => {
  const match = play(game(), F, N);
  const receipt = last(match);
  for (const current of [match, play(match, M)]) {
    const retry = applyAction(current, structuredClone(receipt.request), evidence(50));
    assert.equal(retry.duplicate, true);
    assert.equal(retry.match, current);
    assert.equal(retry.receipt, receipt);
    assert.throws(() => applyAction(current, { ...receipt.request, command: toss(F) }, evidence(50)),
      /Conflicting action ID/);
    checkReplay(current);
  }
});
test("S33 Leaner steals all first modifiers once", () => {
  const match = play(start(2, 1), NHS, lean(F));
  values(match, 7, 2, 0, 9);
  next(match, 2, 10, "B");
});
test("S34 independent Leaner modifiers win by target", () => {
  const match = play(start(2, 1), NHS, lean(FHS));
  values(match, 7, 5, 0, 12);
  win(match, 2, 13, "B", "target");
});
test("S35 reversed Leaner leaves previously earned points intact", () => {
  const match = play(start(1, 2, "B"), F, lean(N));
  values(match, 3, 2, 5, 0);
  next(match, 6, 2, "A");
});
test("S36 displaced Donk ends non-scoring", () => {
  const match = play(start(2, 1), N, knock(F, M));
  values(match, 3, 2, 0, 2);
  next(match, 2, 3, "B");
});
test("S37 failed Knock-Out preserves original modifiers", () => {
  const match = play(start(1, 1), NHS, knock(M, F));
  values(match, 7, 0, 7, 0);
  next(match, 8, 1, "A");
});
test("S38 Knock-Out reevaluates landing outside hex", () => {
  const match = play(start(2, 1), NH, knock(N, F));
  values(match, 6, 3, 2, 3);
  next(match, 2, 2, "B");
});
test("S39 reversed Knock-Out tie preserves B as opener", () => {
  const match = play(start(1, 1, "B"), N, knock(F, F));
  values(match, 2, 3, 2, 2);
  next(match, 1, 1, "B");
});
test("S40 defended Farewell stays in overtime with original opener B", () =>
  next(play(expire(start(4, 4, "B")), I, I), 4, 4, "B", "overtime"));
test("S41 B exceeds skunk threshold", () => {
  const fixture = start(0, 5);
  win(play(fixture, M, N), 0, 8, "B", "skunk", fixture);
});
test("S42 Leaner triggers skunk", () => {
  const match = play(game(), NHS, lean(F));
  values(match, 7, 2, 0, 9);
  win(match, 0, 9, "B", "skunk");
});
