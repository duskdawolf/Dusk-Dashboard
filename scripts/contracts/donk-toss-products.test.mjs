import test from "node:test";
import assert from "node:assert/strict";
import "./offline.mjs";

const { exhibition } = await import("@/lib/donk-toss/exhibition");
const { POST } = await import("@/app/api/donk-toss/preview/route");
const fixture = (scene = "arena", count = 4, size = 16) => ({ scene, count, size, elapsed: 0, actions: [] });
const toss = (kind, court = 1, id = kind, confirmed = true) => ({
  court,
  elapsed: 0,
  id,
  command: { kind: "toss", observation: { kind }, confirmed },
});
const request = async (input) =>
  POST(new Request("https://example.invalid/", { method: "POST", body: JSON.stringify(input) }));

test("exhibition preserves physical court slots, 16/32 draws, deterministic replay and the v1.2 rules", () => {
  for (const count of [1, 2, 3, 4])
    for (const size of [16, 32]) {
      const d = fixture("arena", count, size);
      const state = exhibition(d);
      assert.deepEqual(exhibition(d), state);
      const { board, remotes } = state;
      assert.equal(board.matches.length, size - 1);
      assert.deepEqual(
        board.courts,
        Array.from({ length: count }, (_, i) => String(i + 1)),
      );
      for (const remote of remotes) {
        assert.equal(remote.rules.version, "1.2");
        assert.deepEqual(
          remote.game.state.position.score,
          board.matches.find((m) => m.court === remote.court).score,
        );
      }
      assert.ok(exhibition(fixture("bracket", count, size)).board.matches.every((m) => m.score === null));
    }
  const idle = exhibition(fixture("idle"));
  assert.deepEqual(idle.board.courts, ["1", "2", "3", "4"]);
  assert.deepEqual(
    idle.remotes.map((r) => !!r.game),
    [true, false, true, true],
  );
});

test("demo scenes exercise actual receipts, provisional scores, independent turns, correction and advancement", () => {
  const d = fixture();
  const before = exhibition(d);
  d.actions.push(toss("feet"), toss("immaculate", 2), toss("sitting", 3));
  const { board, remotes } = exhibition(d);
  assert.deepEqual(remotes[0].game.state.position.score, before.remotes[0].game.state.position.score);
  assert.equal(remotes[1].game.state.position.turn.kind, "farewell_pending");
  assert.equal(board.matches.find((m) => m.slot === 5).A, remotes[2].game.winner);
  assert.deepEqual(remotes[3].game, before.remotes[3].game);
  d.actions.push(toss("leaner_defense", 2), {
    court: 3,
    id: "undo",
    elapsed: 0,
    command: { kind: "undo", targetId: "sitting", reason: "Review" },
  });
  const corrected = exhibition(d).board;
  assert.equal(corrected.feed.items.at(-2).resolution, "defended");
  assert.equal(corrected.feed.items.at(-1).corrects, board.feed.items.at(-1).seq);
  assert.equal(corrected.matches.find((m) => m.slot === 5).A, null);
  assert.equal(exhibition(fixture("overtime")).remotes[0].game.state.position.phase, "overtime");
  for (const [scene, actions, method] of [
    ["skunk", [toss("snout"), toss("miss")], "skunk"],
    ["final", [toss("sitting")], "sitting"],
  ]) {
    const result = exhibition({ ...fixture(scene), actions });
    assert.equal(result.remotes[0].game.method, method);
    if (scene === "final") {
      assert.equal(result.board.champion, result.remotes[0].game.winner);
      assert.ok(result.board.runnerUp);
      assert.equal(result.board.mode, "championship");
      assert.equal(result.board.stages.final.target, 15);
    }
  }
});

test("preview accepts only synthetic replay and rejects duplicate or unconfirmed terminal inputs", async () => {
  const d = fixture();
  process.env.DONK_TOSS_PUBLIC_ENABLED = "true";
  assert.equal((await request(d)).status, 200);
  assert.equal((await request({ ...d, sessionId: "live" })).status, 409);
  assert.equal((await request({ ...d, actions: [toss("miss"), toss("miss")] })).status, 409);
  const r = await request({ ...d, actions: [toss("sitting", 1, "terminal", false)] });
  assert.equal((await r.json()).error, "Terminal confirmation required");
  delete process.env.DONK_TOSS_PUBLIC_ENABLED;
});

test("public tournament features are closed before launch, independently of database credentials", async () => {
  const live = await import("@/app/api/donk-toss/live/route");
  const directory = await import("@/app/api/donk-toss/directory/route");
  for (const flag of [undefined, "false", "1"]) {
    if (flag === undefined) delete process.env.DONK_TOSS_PUBLIC_ENABLED;
    else process.env.DONK_TOSS_PUBLIC_ENABLED = flag;
    const r = await live.GET(new Request("https://example.invalid/?sessionId=arbitrary"));
    assert.equal(r.status, 404);
    assert.equal(r.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await (await directory.GET()).json(), []);
    assert.equal((await request(fixture())).status, 404);
  }
  delete process.env.DONK_TOSS_PUBLIC_ENABLED;
});
