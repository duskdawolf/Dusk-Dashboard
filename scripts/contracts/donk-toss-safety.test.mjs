import test from "node:test";
import assert from "node:assert/strict";
import {
  F, N, M, FH, FHS, NHS, I, D, defense, lean, knock,
  game, play, expire, last, undo, applyAction, evidence, request, toss, act, checkReplay,
  pinSessionRules, startMatch, replay, permittedOutcomes,
} from "./donk-toss-fixtures.mjs";

test("match start requires a matching immutable v1.2 pin and no editable score", () => {
  const { setup } = game();
  const { rules } = setup;
  assert.equal(rules.version, "1.2");
  assert.deepEqual(rules.stages.preliminary, { target: 11, margin: 2, skunk: 7, clockMs: 300_000 });
  assert.deepEqual(rules.stages.final, { target: 15, margin: 2, skunk: 7, clockMs: null });
  assert.equal(rules.hash, "4dba3831a49d15096906d95680c3d8f84e38fa9abbdf7971191d873c05c11f17");
  assert.equal(pinSessionRules("two", { preliminary: { clockMs: 300_000, target: 11 } }).hash, rules.hash);
  assert.throws(() => { rules.stages.final.target = 1; }, TypeError);
  assert.throws(() => startMatch({ ...setup, sessionId: "other" }), /Wrong session/);
  assert.throws(() => startMatch({ ...setup, score: { A: 10, B: 1 } }));
  assert.throws(() => startMatch({ ...setup, rules: undefined }));
  assert.throws(() => startMatch({ ...setup, rules: { ...rules, version: "1.1" } }));
  const altered = structuredClone(setup);
  altered.rules.stages.final.margin++;
  assert.throws(() => startMatch(altered), /Rules hash mismatch/);
  for (const target of [0, -1, 1.5]) assert.throws(() => pinSessionRules("bad", { final: { target } }));
});

test("stage configuration changes the pin and applies only to the selected stage", () => {
  const settings = { target: 3, margin: 3, skunk: 6, clockMs: 15_000 };
  const rules = pinSessionRules("two", { final: settings });
  settings.target++;
  assert.notEqual(rules.hash, game().setup.rules.hash);
  const final = game("B", "final", rules);
  assert.equal(play(final, F, M).state.position.result, null);
  assert.deepEqual(play(final, N, M).state.position.result, { winner: "B", method: "target" });
  assert.deepEqual(play(final, NHS, M).state.position.result, { winner: "B", method: "skunk" });
  assert.equal(expire(final, 15_000).state.position.phase, "overtime");
  assert.throws(() => expire(game("A", "preliminary", rules), 15_000), /expiry unavailable/);
  assert.throws(() => expire(game("A", "final"), 60_000_000), /expiry unavailable/);
});

test("same action ID works in two sessions without mixing scope, revisions or receipts", () => {
  const first = game();
  const second = game("B", "preliminary", pinSessionRules("two"));
  const cmd = request(first, toss(M));
  const one = play(first, M);
  const two = play(second, F);
  assert.equal(last(one).request.id, last(two).request.id);
  assert.equal(last(one).thrower, "A");
  assert.equal(last(two).thrower, "B");
  assert.throws(() => applyAction(second, cmd, evidence(1)), /scope/);
  for (const field of ["court", "matchId", "sessionId", "refereeId", "rulesVersion", "rulesHash"]) {
    assert.throws(() => applyAction(first, { ...cmd, [field]: "other" }, evidence(1)));
  }
  assert.throws(() => applyAction(one, cmd, { ...evidence(2), assignedRefereeId: "ref-2" }), /referee/);
  assert.throws(() => applyAction(first, cmd, { ...evidence(1), actorId: "spectator" }), /referee/);
  const reassigned = applyAction(one, { ...request(one, toss(F)), refereeId: "ref-2" },
    { ...evidence(2), assignedRefereeId: "ref-2", actorId: "ref-2" });
  assert.equal(reassigned.receipt.thrower, "B");
  checkReplay(reassigned.match);
  checkReplay(two);
});

test("one revision advances once and caller-supplied points, turns and time are rejected", () => {
  const match = game();
  const input = request(match, toss(F));
  const progressed = play(match, M);
  assert.throws(() => applyAction(progressed, { ...input, id: "second" }, evidence(2)), /Stale/);
  for (const field of [{ player: "B" }, { score: 7 }, { delta: 3 }, { atMs: 1 }, { expired: true }]) {
    assert.throws(() => applyAction(match, { ...input, ...field }, evidence(1)));
    assert.throws(() => play(match, { ...F, ...field }));
  }
  assert.throws(() => applyAction(match, input, { ...evidence(1), assignedRefereeId: "" }));
  assert.throws(() => applyAction(match, input, { atMs: 1 }));
  assert.equal(progressed.state.revision, 1);
});

test("terminal actions need confirmation and normal misses do not", () => {
  const miss = act(game(), { kind: "toss", observation: M });
  assert.equal(miss.state.position.turn.player, "B");
  for (const [before, observation] of [
    [game(), D], [play(game(), I), M], [play(game(), NHS), M], [play(expire(game()), N), F],
  ]) {
    assert.throws(() => act(before, { kind: "toss", observation }), /confirmation/);
    assert.throws(() => act(before, { ...toss(observation), confirmed: false }), /confirmation/);
    assert.equal(before.state.position.result, null);
  }
  assert.throws(() => act(play(game(), N, M), { kind: "expire" }, 300_000), /confirmation/);
});

test("special interactions are restricted by turn and mat state", () => {
  for (const o of [lean(F), defense, knock(F, M), { kind: "perfect" }, { ...D, hex: true }, { ...I, style: true }]) {
    assert.throws(() => play(game(), o));
  }
  assert.throws(() => play(game(), F, defense));
  assert.throws(() => play(game(), M, lean(F)));
  assert.throws(() => play(game(), F, lean(M)));
  assert.throws(() => play(game(), F, knock(N)), /final position/);
  assert.throws(() => play(game(), F, knock(F, D)));
  assert.throws(() => play(game(), F, knock(N, FHS)));
  assert.throws(() => play(game(), I, knock(F, F)), /Invalid Farewell/);
  assert.throws(() => play(game(), I, lean(F)), /Invalid Farewell/);
  const ordinary = ["miss", "feet", "snout", "immaculate", "sitting"];
  const options = (...throws) => permittedOutcomes(play(game(), ...throws).state.position.turn);
  assert.deepEqual(options(), ordinary);
  assert.deepEqual(options(N), [...ordinary, "leaner", "knock_out"]);
  assert.deepEqual(options(I), [...ordinary, "leaner_defense"]);
  assert.deepEqual(options(F, I), ordinary);
  assert.deepEqual(options(D), []);
});

test("V1 successful displacement keeps earned style only on a scoring landing and reevaluates hex", () => {
  const first = { ...N, style: true };
  const displaced = play(game(), first, knock(NHS, FH));
  assert.deepEqual(last(displaced).effect.adjusted, { A: 5, B: 7 });
  assert.deepEqual(displaced.state.position.score, { A: 0, B: 2 });
  assert.deepEqual(last(play(game(), NHS, knock(F, M))).effect.adjusted, { A: 0, B: 2 });
  assert.deepEqual(last(play(game(), NHS, knock(M))).effect.adjusted, { A: 7, B: 0 });
  checkReplay(displaced);
});

test("V2 only explicit reasoned pauses stop elapsed time, including during Farewell", () => {
  const setup = { ...game().setup, startedAtMs: 8_000 };
  const pending = act(startMatch(setup), toss(I), 307_000);
  const pause = { kind: "pause", reason: "Unsafe court" };
  assert.throws(() => act(pending, { ...pause, reason: " " }));
  const paused = act(pending, pause, 307_500);
  assert.throws(() => act(paused, pause), /clock transition/);
  assert.throws(() => play(paused, I), /paused/);
  assert.throws(() => expire(paused, 500_000), /paused/);
  const resumed = act(paused, { kind: "resume", reason: "Clear" }, 400_000);
  assert.equal(resumed.state.clock.elapsedMs, 299_500);
  assert.throws(() => expire(resumed, 400_499), /expiry unavailable/);
  const expired = expire(resumed, 400_500);
  assert.throws(() => expire(expired, 400_501), /expiry unavailable/);
  const defended = play(expired, defense);
  assert.equal(defended.state.position.phase, "overtime");
  assert.equal(defended.state.clock.elapsedMs, 300_001);
  checkReplay(defended);
});

test("late clock evidence blocks a new regulation round but protects active throws and specials", () => {
  assert.throws(() => act(game(), toss(F), 300_000), /Resolve clock expiry/);
  const first = act(game(), toss(N), 299_999);
  assert.throws(() => act(first, toss(F), 299_998), /out of order/);
  assert.deepEqual(act(first, toss(F), 300_000).state.position.result, { winner: "A", method: "time" });
  const pending = act(first, toss(I), 300_001);
  assert.equal(pending.state.clock.expired, true);
  assert.deepEqual(play(pending, F).state.position.result, { winner: "B", method: "immaculate" });
  assert.equal(play(pending, I).state.position.phase, "overtime");
  const reopened = undo(expire(first), last(first).request.id);
  assert.throws(() => play(reopened, N), /Resolve clock expiry/);
  checkReplay(expire(reopened, 300_010));
});

test("Sitting overrides provisional throws, cancellation and overtime", () => {
  for (const match of [play(game(), NHS, D), play(expire(game()), NHS, D), play(expire(game()), I, D)]) {
    assert.deepEqual(match.state.position.result, { winner: "B", method: "sitting" });
    assert.deepEqual(match.state.position.score, { A: 0, B: 0 });
    checkReplay(match);
  }
});

test("undo is ordered, append-only and locked when downstream play starts", () => {
  const first = play(game(), NHS);
  const won = play(first, M);
  const correction = { kind: "undo", targetId: last(won).request.id, reason: "Line ruling" };
  assert.throws(() => act(won, { ...correction, reason: "" }));
  assert.throws(() => undo(won, last(first).request.id), /latest/);
  assert.throws(() => applyAction(won, request(won, correction),
    { ...evidence(4), downstreamStarted: true }), /supervisor review/);
  const corrected = act(won, correction);
  assert.throws(() => act(corrected, correction), /latest/);
  const resetRound = undo(corrected, last(first).request.id);
  assert.deepEqual(resetRound.state.position, game().state.position);
  assert.equal(resetRound.history.length, 4);
  assert.equal(won.state.position.result.method, "skunk");
  checkReplay(play(resetRound, M, N));
});

test("replay rebuilds every receipt from inputs and evidence alone and rejects corrupt ordering", () => {
  const ruling = { ...M, reason: "Foot fault" };
  const match = play(game("B"), ruling, F, N, I, I, D);
  ruling.reason = "changed";
  assert.equal(match.history[0].request.command.observation.reason, "Foot fault");
  assert.throws(() => { match.state.position.score.A++; }, TypeError);
  assert.throws(() => { match.history[0].evidence.atMs++; }, TypeError);
  assert.throws(() => { match.history.pop(); }, TypeError);
  const log = structuredClone(match.history);
  log[0].thrower = "A";
  log.at(-1).state.position.result.winner = "B";
  assert.deepEqual(replay(match.setup, log), match);
  assert.throws(() => replay(match.setup, log.slice(1)), /Stale/);
  assert.throws(() => replay(match.setup, [...log, last(match)]), /Duplicate receipt/);
  checkReplay(match);
});

test("all 162 ordered ordinary pairs and 128 scoring Leaner pairs progress without choosing a player", () => {
  const landings = [
    [M, 0], [F, 2], [{ ...F, style: true }, 3], [FH, 4], [FHS, 5],
    [N, 3], [{ ...N, style: true }, 4], [{ ...N, hex: true }, 6], [NHS, 7],
  ];
  for (const opener of ["A", "B"]) {
    const responder = opener === "A" ? "B" : "A";
    for (const [first, p] of landings) {
      const pending = play(game(opener), first);
      assert.equal(last(pending).thrower, opener);
      assert.equal(pending.state.position.turn.player, responder);
      for (const [second, q] of landings) {
        const scenarios = [[second, p - q]];
        if (p && q) scenarios.push([lean(second), -(p + q)]);
        for (const [observation, net] of scenarios) {
          const match = play(pending, observation);
          const { score, round, result, turn } = match.state.position;
          assert.equal(last(match).thrower, responder);
          assert.equal(score[opener], Math.max(0, net));
          assert.equal(score[responder], Math.max(0, -net));
          const leader = net < 0 ? responder : opener;
          if (Math.abs(net) >= 7) {
            assert.deepEqual(result, { method: "skunk", winner: leader });
            assert.equal(turn, null);
          } else {
            assert.equal(round, 2);
            assert.deepEqual(turn, { kind: "first_throw", player: leader });
          }
          checkReplay(match);
        }
      }
    }
  }
});
