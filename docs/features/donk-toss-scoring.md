# R2 · Furry Donk Toss Live scoring

**CURRENT** · The [TypeScript engine](../../src/lib/donk-toss/scoring.ts) reduces one
match in memory. Its authority is the [owner-confirmed PRD v1.2, revision 1215099](https://github.com/duskdawolf/Dusk-Dashboard/blob/1215099cecd80e6ec396696488d59ce068178e50/docs/features/Donk-Toss-Live-PRD.md),
especially §§4–5, 6.3, 11.1 and 13. It runs without UI, database, network, wall
clock or random input. It makes no application writes.

## Match contract

1. Supply the [R1 session](project-sessions.md) ID to `pinSessionRules` with
   approved stage settings. Keep the returned version, configuration and hash
   together. `startMatch` checks the session and hash, freezes a copy, and
   starts at 0–0 with the chosen opener. Both stages default to a two-point
   margin and skunk at seven. Preliminaries use 11 points and 300,000 ms.
   Finals use 15 points and default to untimed. Select a timed final before play.
2. Pass `applyAction(match, request, evidence)` the match returned by the engine.
   A request carries session, court, match, referee, unique action ID, expected
   revision, rules version/hash and one typed command. The trusted caller provides
   the authenticated actor, current referee assignment for this scope, timestamp
   and downstream-start flag independently. All times use milliseconds on the
   same time base. Never accept the match or evidence from a referee device.
3. Use the returned match only on acceptance. Read the thrower, effect, clock,
   score, next turn and winner from the receipt. `permittedOutcomes(turn)` lists
   valid landing kinds for the turn. Pause and clock checks still apply. A
   terminal toss or expiry requires explicit confirmation. Rejection leaves
   the last accepted state unchanged.
4. Record accepted requests with their original evidence in order. `replay(setup,
   actions)` reconstructs the entire match from these fields and ignores any
   saved scores, effects and winners. A matching retry returns the original
   receipt and leaves the current match unchanged. Never append it a second
   time. A changed payload with the same ID or a new action against a stale
   revision fails. IDs are scoped to one match.
5. Correct the latest active toss with a reasoned `undo` naming its action ID.
   This appends a receipt, restores the previous position and preserves elapsed
   time. It cannot delete history, rewind a clock or silently replace a result
   after downstream play starts. A locked result requires supervisor review.

[Rules](../../src/lib/donk-toss/rules.ts) pin version `1.2` and SHA-256 over an
ordered manifest of version and stage settings. The default digest is
`4dba3831a49d15096906d95680c3d8f84e38fa9abbdf7971191d873c05c11f17`.
It identifies a configuration. Approval and access checks remain the caller's
responsibility. A semantic change needs a fresh version and must retain replay
of accepted matches under their original interpretation.

## Resolution

[Round logic](../../src/lib/donk-toss/round.ts) derives the active player. A first
ordinary throw is provisional. Cancellation pays only the difference. The scorer
opens next, and ties retain the opener. A Leaner takes the opponent's full
modified throw value once and adds the attacker's independently evaluated value.
A successful Knock-Out requires the first Donk's revised landing, and a missed
attack preserves the first value. Skunk uses a threshold, including overshoots.

An opening Immaculate leaves the mat occupied for one response. A second-throw
Immaculate clears it for one extra response. Only the occupied form allows a
defensive Leaner. Either permits Immaculate defense. Both restore the confirmed
score and original opener on defense. Sitting wins immediately with the last
confirmed score, including in Farewell or overtime.

Expiry between rounds requires an explicit expiry command before further play.
During a round, expiry evidence protects the second throw and any required
Farewell. At resolution a rules win takes precedence, otherwise the leader wins
on time or a tie enters overtime. Tied rounds repeat until a net award or special
win. Only logged, reasoned pauses stop elapsed time.

## Verification report

Tested from [R1 a449664](https://github.com/duskdawolf/Dusk-Dashboard/pull/2)
with Node 24.22.3, lockfile dependencies and the repository's network-blocking
test harness. The [vector suite](../../scripts/contracts/donk-toss-vectors.test.mjs)
names each §11.1 case separately. The passing ID sequence matched the pinned
PRD exactly, with no gaps or repeats.

| IDs | Assertions | Passed |
| --- | --- | --- |
| S01–S06 | Cancellation, order, provisional values, hex before style and invalid misses | 6/6 |
| S07–S12 | Target, lead, exact and overshoot skunks, grand final | 6/6 |
| S13–S20 | Both Farewell paths, clear or occupied mat, defense, failure and invalid interactions | 8/8 |
| S21–S23 | Sitting from behind and on each Farewell | 3/3 |
| S24–S28 | Boundary and mid-round expiry, overtime and protected response | 5/5 |
| S29–S32 | Leaner, Knock-Out, compensating undo and retry receipts | 4/4 |
| S33–S35 | Full additive theft with both modifier sets and reversed order | 3/3 |
| S36–S39 | Displacement, failed attack, lost hex and reversed cancellation | 4/4 |
| S40–S42 | Overtime opener restoration and two skunk crossings | 3/3 |
| **Total** | **Scoring acceptance** | **42/42** |

Most nonzero scores are reached by playing ordinary rounds from zero. S21 and
S41 specify A opening after B alone scored. The tests supply those two positions
directly and replay from those fixtures. There is no score setter in the engine.

The [additional checks](../../scripts/contracts/donk-toss-safety.test.mjs)
cover immutable pins, scoped identities, stale commands, terminal confirmation,
illegal inputs, V1 and V2, downstream locks, corrections and serialized replay.
One of these tests checks all 162 ordered ordinary landing combinations and
128 scoring Leaner combinations across both openers, including full replay.

| Local check | Result |
| --- | --- |
| `node --test --test-isolation=none scripts/contracts/donk-toss-vectors.test.mjs` | 42 passed |
| `node --test --test-isolation=none scripts/contracts/donk-toss-safety.test.mjs` | 13 passed |
| `npm test` | 73 passed, including 18 pre-existing contracts, zero failed or skipped |
| `npm run typecheck -- --incremental false` | Passed |
| `NEXT_TELEMETRY_DISABLED=1 npm run build -- --webpack` | Passed locally, 74/74 pages |
| `git diff --cached --check` | Passed |

## Separate release gates

- **R1 hosted verification remains open.** Check real sign-in, grants and
  PostgREST routing in staging. Verify the existing official edition and source
  approval through the directory workflow. Keep both sessions on the same
  project deployment. Scoring does not create a personal deployment.
- **Operations remain pending.** This reducer cannot serialize independent
  writers, persist receipts, authenticate devices or advance brackets. Durable
  session pins, assignment checks, transactional locking, downstream result
  protection and recovery need their own review and isolated integration tests.
- **Rehearsal remains required.** Confirm V1 final-position hex and retention
  of earned style only on a scoring displaced Donk. Validate V2 pauses, clock
  boundaries, response completion and overtime. Confirm V3 session details,
  audience policy, final clock, capacity and display-name consent. Rehearse two
  tournaments with recovery and manual fallback before any live release.
