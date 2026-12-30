# R3 · Furry Donk Toss Live tournament operations

**CURRENT in this branch** · [PRD v1.3](https://github.com/duskdawolf/Dusk-Dashboard/blob/fbb7725adc950a30d24461930402efa15635c020/docs/features/Donk-Toss-Live-PRD.md)
defines tournament operations. The [R2 scoring engine](donk-toss-scoring.md)
remains at **v1.2**. No scoring files or acceptance vectors changed. This
implementation is for review and isolated testing. Hosted verification is pending.

## Initialize a tournament

1. In [Master Control](../../src/app/dashboard/donk-toss/TournamentControl.tsx)
   open `/dashboard/donk-toss`. Pick a saved session directly or open the edition for a new tournament.
   Deployment Ops shows the same authorized session links. The app finds the permanent project with slug
   `donk-toss` and a verified, scheduled directory edition. An administrator can
   activate the link through [R1](project-sessions.md). Editors use their assigned
   active links. The same link works for a single event or a recurring convention.
2. Review the session list. Choose a private draft or **New Tournament Deployment**.
   Each tournament is one child session. The same edition and project can have
   any number. Enter a name and choose **Save draft**. Wait for **Draft saved
   privately** before leaving. Reopen the draft under the same edition on
   any authorized device. The workspace URL keeps the link and session IDs.
   Saving remembers optional times, room, audience, settings, roster flags
   and unadded names. It creates no bracket and enables no public coverage.
3. Enter the approved schedule in the displayed edition timezone, even while
   traveling. If the Directory has no usable zone, check the UTC fallback.
   Missing daylight saving times require another time. For repeated times,
   select the intended offset. Review the venue time before initialization.
   Select audience,
   capacity, one to four courts and stage rules. Enter one alias or paste names
   on separate lines. Disambiguate duplicates, record consent, check players in
   and withdraw absentees. Unconsented names appear publicly by seed only.
4. Choose **Preview bracket** once both times are set and at least two players
   are checked in. The default uses a server-side random shuffle. Manual seeding
   follows roster order. The server persists the exact ordered draw, explicit
   byes and rules before returning the review. Refresh recovers that preview.
   Editing and saving a draft replaces an unconfirmed preview. Preview it again
   before confirming **Initialize Tournament**. Entry, bracket and court
   creation commit together. Repeating confirmation returns the current sequence.
   Reseeding needs a reviewed replacement before the first journal entry.
5. Assign ready matches individually or together in physical court order. An
   administrator can choose **Assign me** for an empty court and **Open remote**. For another official, use **Manage referee** with their existing profile UUID through R1. The
   operator chooses an opener and explicitly starts each match. A dashboard
   operator who is also the current referee can pause, resume and undo the latest
   toss with a reason. Operators can hold a court or record a forfeit.
6. Review the complete bracket before signing. Sign-off verifies replay and
   advancement, locks results and disables coverage. Release reviewed results
   separately. The parent publication gates always apply.

## Ownership and commit protocol

The [additive migration](../../supabase/migrations/20261219_donk_toss_tournaments.sql)
follows R1. The private `toss` schema has RLS and no browser grants. The
server-only invoker RPCs explicitly revoke default public execution. Keep the
schema outside exposed schemas and Realtime publications.

`saveDraft` uses the existing private `donk_preview` transaction and sequence.
Before initialization, the pending JSON holds either unfinished setup or a
generated draw. Only the latter has a confirmation token. The session title
appears immediately in Master Control. Initialization commits the proposed
schedule and audience to the session. An initialized draw cannot be replaced
by a draft. No extra migration is required.

| Relation | Responsibility |
| --- | --- |
| `public.sessions`, `project_deployments` | R1 schedule, visibility, audience and canonical owner. No personal deployment is created |
| `public.session_referees` | R1 assignment with a rotating ID. Revoke, replace or suspend invalidates earlier device authority |
| `toss.tournaments` | One settings row per session, pending review, approved rules, draw ID, session sequence, coverage and result lock |
| `toss.entrants`, `toss.courts` | Session-local seeds, alias consent and physical courts |
| `toss.matches` | One bracket slot with participants, assignment, initial setup, current state, revision and result |
| `toss.reservations` | Enforce one occupied court per entrant across both player positions with a unique key |
| `toss.actions` | Insert-only journal of starts, accepted scoring receipts, forfeits and recovery operations |

The final occupies slot 1. Children 2k and 2k+1 feed the two sides of slot k.
This fixes every destination and rules out cycles. A bye advances at initialization.
An ordinary result advances in the scoring transaction. An authorized undo can
retract advancement before the downstream match starts. A started or decided
downstream match blocks the correction. Hold the affected result for review.

[Server operations](../../src/lib/donk-toss/tournament.ts) replay accepted inputs
under the stored rules and compare receipts, revision, state and result. The
server derives the next receipt with the database clock. The commit RPC locks
the session sequence, match and current grant, then rechecks the parent chain,
actor, assignment ID, rules, revision, result lock and any downstream impact.
It commits the receipt, state, court reservation and advancement together.
A short session lock orders actions across courts. Each court submits against
its own match revision. Identical retries recover the original acknowledgement.
Changed ID reuse fails. A lost acknowledgement requires a snapshot and receipt
check before continuing.

## HTTP contracts

| Route | Boundary |
| --- | --- |
| [Admin](../../src/app/api/admin/donk-toss/route.ts) | `GET /api/admin/donk-toss` accepts `search`, `linkId` or `sessionId`. POST accepts a session ID, expected session sequence and [typed management command](../../src/lib/donk-toss/tournament.ts) |
| [Court](../../src/app/api/donk-toss/court/route.ts) | `GET /api/donk-toss/court?sessionId=…&court=1` returns the assigned match, rules, current lease and acknowledgement IDs. POST carries sessionId, matchId, court, assignment, id, expectedRevision, rulesVersion, rulesHash and an R2 command. The server supplies actor and evidence |
| [Spectator](../../src/app/api/donk-toss/live/route.ts) | `GET /api/donk-toss/live?sessionId=…` returns a [safe projection](../../src/lib/donk-toss/projection.ts) of bracket, scores, result status and structured play-by-play. Optional court or matchId filter, exclusive before or after sequence, limit 1–100 with default 50 |

Responses are private and uncached. A public read needs an eligible published
project, active public link, official scheduled edition, accepted timed public
session, explicitly all-ages audience and active broadcast authorization.
Unlisted, pending and restricted sessions are withheld. No title-based age
inference. Every request rechecks eligibility. No raw subscription channel.

Read the bracket and feed from one response. Use `sessionId` plus each event's
`seq` for ordering and deduplication. Administrative writes can leave sequence
gaps. A correction references the superseded sequence. A provisional landing
never changes the confirmed score. Fetch the latest snapshot on reconnect or
visibility change and use the last delivered event sequence for backfill.
Independent feeds may reuse local request IDs. Discard prior coverage when
access is withdrawn. Master Control polls visible active sessions every eight
seconds and disables mutations when refresh fails.

## Recovery and release

- Freeze the affected court and read back the last acknowledged score and
  revision. Record subsequent play on numbered paper sheets with two officials.
  A supervisor verifies the baseline and authorizes reconciliation. Only a
  separately assigned referee can submit missing actions with a `paper` reference.
  Ordinary scoring remains blocked during the hold. Replay and bracket verification
  precede explicit restoration. Use manual adjudication if elapsed time or a
  downstream match prevents faithful reconstruction. Never backdate a client clock.
- The hosted database must provide the server role its R1 prerequisite access,
  including row locks on projects, profiles, editions, links, sessions and
  assignments, session creation and assignment rotation. Test on a restored
  staging copy first. Verify grants and denial of direct browser RPC access.
  Rehearse a backup restore before cutover. Withhold routes or revert the app
  on failure, retain receipts and fix forward. Do not drop played brackets.
- **R1 hosted gates remain open.** Verify real Supabase Auth, grants, PostgREST
  behavior and the existing official directory occurrence with source approval.
  No hosted SQL, reset, provider action or production cutover is part of this work.
- The 128-entry cap is an implementation bound. Venue capacity is an independent
  operational choice. Rehearse realistic load, clock behavior, V1–V3, connectivity
  loss and two complete tournaments with recovery. The server processes session
  history to derive the feed before windowing. Measure response time at the
  intended field size before release.

## Verification report

Based on [PR #3](https://github.com/duskdawolf/Dusk-Dashboard/pull/3) at
`62f377a`. The [database suite](../../scripts/integration/tournaments.test.mjs)
uses disposable network-disabled PostgreSQL 17 containers with synthetic identity
claims. HTTP handler tests use an offline Auth and SDK transport double backed
by the real transaction functions. The local browser harness used synthetic
API responses. These checks do not establish hosted behavior.

| Check | Result |
| --- | --- |
| Node 24.22.3, clean lockfile install | Passed with the offline npm cache and lifecycle scripts disabled |
| `npm test` | 76 passed. All 73 baseline contracts including S01–S42 plus [three tournament contracts](../../scripts/contracts/tournament-operations.test.mjs) covering field sizes 2–128, roster validation and envelopes |
| `npm run test:database` | 11 R1 and 7 R3 scenarios passed. No failures or skips |
| `npm run typecheck -- --incremental false` | Passed |
| `NEXT_TELEMETRY_DISABLED=1 npm run build -- --webpack` | Passed locally, 77/77 pages |
| Headless Chromium on the setup components, 390 and 1280 px | Passed edition selection, pasted roster, check-in, preview, reload, confirmation and court assignment without horizontal overflow |
| `git diff --cached --check` | Passed |

| PRD §11.2 | Evidence and scope |
| --- | --- |
| 1, 7 | Three independent tournaments under one link, a fourth on another edition, randomized and deliberate seeding, explicit byes, checked-in entrants, concurrent confirmation, pre-play replacement, replayed confirmation, cross-session FK rejection and unchanged personal records |
| 2, 3 | Four active courts, different writers, reassignment, revoke and regrant, wrong identities and stale grants, two blocked PostgreSQL connections competing on one revision, duplicate and altered retries, player and court overlap rejection |
| 4 | Two signed synthetic brackets. Target, skunk, Sitting, both Farewell paths, expiry, overtime, byes, forfeit, undo, downstream lock, recovery and replay against stored results |
| 5, 6 | Database and API projection checks for parent gates, audience, broadcast withdrawal, historical brackets, champion, runner-up, methods and new edition isolation. Archive navigation and public display checks belong to R4 |
| 8 | Interleaved courts, separate live sessions, private-field filtering, provisional values, correction references, sequence windows, repeated delivery, paper hold and stale access denial |

R4 retains the mobile referee remote, public live center, permanent archive
navigation, arena display and real-device reconnect and offline presentation.
No public UI or live release is included here.
