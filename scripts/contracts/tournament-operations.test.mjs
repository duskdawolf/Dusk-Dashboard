import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import "./offline.mjs";

const { pinSessionRules } = await import("@/lib/donk-toss/scoring");
const { createDraw, management, scoreInput } = await import("@/lib/donk-toss/tournament");
const sessionId = randomUUID();
const link = randomUUID();
function plan(n, extra = {}) {
  return management.parse({
    sessionId,
    seq: 0,
    command: {
      kind: "preview",
      seeding: "manual",
      capacity: 128,
      courts: 4,
      replace: false,
      link,
      schedule: {
        title: "Field",
        room: "",
        starts_at: "2027-01-15T12:00:00Z",
        ends_at: "2027-01-15T14:00:00Z",
        audience: "pending",
      },
      stages: pinSessionRules(sessionId).stages,
      players: Array.from({ length: n }, (_, i) => ({
        alias: "Player " + i,
        consent: false,
        checkedIn: true,
        withdrawn: false,
      })),
      ...extra,
    },
  }).command;
}

test("private setup needs a name but no schedule, draw, or checked-in roster", () => {
  const { replace, ...base } = plan(2);
  const save = {
    ...base,
    kind: "saveDraft",
    schedule: { ...base.schedule, starts_at: null, ends_at: null },
    players: [],
    paste: "",
  };
  const parse = (extra) => management.parse({ sessionId, seq: 0, command: { ...save, ...extra } });
  assert.deepEqual(parse({}).command, save);
  assert.equal(parse({ players: [{ ...base.players[0], checkedIn: false }] }).command.players.length, 1);
  for (const extra of [
    { replace }, { replace: true }, { token: randomUUID() }, { games: [] }, { broadcast: true },
    { schedule: { ...save.schedule, title: " " } },
    { schedule: { ...base.schedule, ends_at: base.schedule.starts_at } },
    { schedule: { ...base.schedule, visibility: "public" } },
  ]) assert.throws(() => parse(extra));
  assert.throws(() => plan(0, { schedule: save.schedule }));
  assert.throws(() => plan(2, { schedule: save.schedule }));
});

test("every supported field size places each seed once and gives byes to highest seeds", () => {
  for (let count = 2; count <= 128; count++) {
    const draw = createDraw(sessionId, plan(count));
    const size = 2 ** Math.ceil(Math.log2(count));
    assert.equal(draw.games.length, size / 2);
    const field = draw.games.flatMap((g) => [g.a, g.b]).filter(Boolean);
    assert.deepEqual(field.sort(), draw.players.map((p) => p.id).sort());
    assert.deepEqual(
      draw.games
        .filter((g) => g.b === null)
        .map((g) => g.a)
        .sort(),
      draw.players
        .slice(0, size - count)
        .map((p) => p.id)
        .sort(),
    );
    assert.equal(draw.players[0].alias, "Player 0");
  }
});

test("entry disambiguates aliases, requires check-in and excludes withdrawals before capacity enforcement", () => {
  const p = plan(3, { capacity: 2 });
  assert.throws(() => createDraw(sessionId, p), /capacity/);
  p.players[2].withdrawn = true;
  p.players[1].checkedIn = false;
  assert.throws(() => createDraw(sessionId, p), /Check in/);
  p.players[1].checkedIn = true;
  p.players[1].alias = "player  0";
  assert.throws(() => createDraw(sessionId, p), /duplicate/);
  p.players[1].alias = "Player 0 II";
  const draw = createDraw(sessionId, p);
  assert.equal(draw.players.length, 2);
  assert.ok(draw.players.every((p) => !p.consent));
  assert.equal(draw.rules.version, "1.2");
});

test("administrative and court commands have separate strict envelopes", () => {
  assert.throws(() => plan(2, { courts: 5 }));
  assert.throws(() => plan(2, { broadcast: true }));
  assert.throws(() => plan(2, { schedule: {} }));
  assert.throws(() =>
    management.parse({
      sessionId,
      seq: 0,
      command: { kind: "initialize", token: randomUUID(), players: [] },
    }),
  );
  assert.throws(() => management.parse({ sessionId, seq: 0, command: { kind: "sign", confirmed: false } }));
  const request = {
    sessionId,
    matchId: randomUUID(),
    id: "x",
    assignment: randomUUID(),
    court: "1",
    expectedRevision: 0,
    rulesVersion: "1.2",
    rulesHash: pinSessionRules(sessionId).hash,
    command: { kind: "expire" },
  };
  assert.ok(scoreInput.safeParse(request).success);
  for (const extra of [
    { atMs: 10000 },
    { actorId: randomUUID() },
    { score: 4 },
    { rulesVersion: "1.3" },
    { assignment: "" },
  ])
    assert.throws(() => scoreInput.parse({ ...request, ...extra }));
});
