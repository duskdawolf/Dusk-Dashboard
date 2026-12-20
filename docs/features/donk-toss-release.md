# Donk Toss Live · R5 release decision

**Historical R5 decision at 8bbb2a7.** The [R5.1 deployment record](donk-toss-deployment.md) now governs the four distinct milestones. The remaining text records the earlier assessment.

**R5 held electronic competition and public release.** Local integration passed. An isolated hosted target, physical rehearsals and owner approval remain open. Keep the paper bracket and two-person scoresheets available. If an essential gate fails, operate manually and leave live coverage off.

Reviewed [PR #5](https://github.com/duskdawolf/Dusk-Dashboard/pull/5) at `d748217` against [PRD v1.3](https://github.com/duskdawolf/Dusk-Dashboard/blob/fbb7725adc950a30d24461930402efa15635c020/docs/features/Donk-Toss-Live-PRD.md), [Revision 2](../architecture/PHASE-0.md), [R1 ownership](project-sessions.md) and the current [R2](donk-toss-scoring.md), [R3](donk-toss-operations.md) and [R4](donk-toss-live.md) implementation. The results below include the local R5 changes. No merge, deployment, hosted SQL, production change or release authorization.

[Operator runbook](donk-toss-operator.md) · [Referee quick start](donk-toss-referee.md) · [Physical rehearsal checklist](donk-toss-rehearsal.md)

## Decision by gate

| Gate | Evidence | Disposition |
| --- | --- | --- |
| Automated contracts and isolated database | 79/79 contracts including S01–S42. 11/11 R1 and 8/8 tournament integration cases. Typecheck and Webpack build passed. | Pass within tested scope |
| Automated end to end | Four signed draws over two editions. Real local password sign-in, Next, GoTrue, PostgREST and PostgreSQL. One arena browser, a spectator, an operator, an editor and five mobile-sized referee contexts. | Pass on the isolated fixture |
| Browser presentation | Chromium exhibition and synthetic HTTP recovery suites, including 1280×720, 1920×1080 and a 390×844 mobile viewport. | Pass in emulation |
| R1 hosted environment and public boundary | Only the existing Dusk Dashboard project was available. No isolated branch or other approved endpoint was identified. It was excluded from testing. | Blocked until isolated staging is available |
| Disputes and recovery | A late correction cannot change a started downstream draw. Operator intervention is required to stop the affected live court. | Resolve or obtain explicit operational acceptance before use |
| Physical and accessibility | Zero on-site tournaments performed. No phone, assistive technology, room, power or projector checks performed. | Open, two full rehearsals required |
| Release | Owner confirms event policy, evidence, staffing and fallback, then authorizes a specific build. | Withheld |

## R1 fit and R5 fixes

The same permanent project joins one canonical directory edition through one active project deployment. Each tournament has its own child session, draw, court assignments, action stream and publication controls. Neither the project nor the edition becomes a second editable personal plan. Project, edition and link entry points resolved the same session IDs. Existing event and preparation records had identical digests before and after the run. The tournament engine, v1.2 rules and vectors, DDL, dependency versions and provider integrations are unchanged.

- **Referee entry.** The normal password flow previously sent assigned referees to the dashboard. [Sign-in](../../src/components/LoginForm.tsx) and the [callback](../../src/app/auth/callback/route.ts) accept a fixed referee destination. Other destinations fall back to the dashboard. Password return was exercised. Hosted email link return still requires verification.
- **Discovery control.** A fresh R1 link is private even after a session is approved. [Master Control](../../src/app/dashboard/donk-toss/TournamentControl.tsx) now shows project and link state. An administrator can explicitly use the existing R1 visibility operation with a shared-impact confirmation. An editor was denied mutation. Reopening the link can restore all previously eligible coverage. Check each session first. Venue mode, schedule and broadcast stay independent.
- **Paper handoff.** [The remote](../../src/components/donk-toss/Remote.tsx) clears a supervised sheet reference after each revision. A second line needs a fresh reference. The test waits for confirmed restoration before resuming and rejects a command prepared before the hold.

## What ran

The [lifecycle test](../../scripts/integration/donk-toss-lifecycle.py) used a temporary production-mode build against [disposable local services](../../scripts/integration/donk_stack.py). Browser actions covered Master Control setup, roster paste, check-in, consent, saved preview and reload, explicit initialization, assignment, start, referee scoring, arena and public views, advancement, review, sign-off and eligible rerelease. Concurrent requests used the signed-in browser sessions. All names, grants, schedule times and occurrences were test data.

| Edition fixture | Session | Entrants / courts | Observed finish |
| --- | --- | --- | --- |
| ANE | Open | 8 / 4 | Seven matches, four simultaneous courts, reassignment, championship and signed results |
| Same ANE link | Encore | 3 / 1 | Explicit bye, supervised paper entry, stale action rejected, signed results |
| Same ANE link | Night | 2 / 1 | Restricted, private, authorized room only. Signed and absent from discovery |
| Different directory edition | Guest | 2 / 1 | Separate activation, final and signed results. Original Open matches and feed still equal |

- **Concurrency.** Eight batches of eight HTTP submissions delivered the same command twice per court. All 32 pairs produced one new effect and one duplicate acknowledgement with matching sequence. Same identifiers on different courts remained independent. Two distinct commands then raced one revision. One returned 200 and the other 409. Changed content under a used ID returned 409. Both displays showed 4–0 on all courts. This bounded burst measures correctness. It gives no hosted throughput guarantee.
- **Recovery.** Referee Undo produced a linked correction. A disconnected arena retained stale scores, referee controls locked, and reconnect during Farewell restored the active defense with no replayed celebration. Leaner defense restored the score. The replaced official lost access and the new official finished the match. Freeze, line entry, replay verification and restore were exercised. Signing checks replay and advancement via [verifyResults](../../src/lib/donk-toss/tournament.ts), locks the bracket and closes broadcast until a further approval.
- **Restricted projector.** An approved operator received the restricted final, a confirmed 2–0 score and the corresponding two-point play. The masked entrant stayed masked. A signed-out viewer received generic 404 responses for the bracket, match, court and both feed directions. A direct match link displayed no Tournament Center. Neither the anonymous viewer nor the assigned referee could open the venue feed. Turning venue output off cleared the operator view. With broadcast still enabled on Open, changing only the audience, schedule visibility or project publication independently cleared the already-open public feed. The authorized projector retained the same scores in each case. The [database and route suite](../../scripts/integration/tournaments.test.mjs) also checked stale eligibility and browser grants.
- **History.** For each of the three eligible signed draws, the browser followed the permanent archive through its deployment, compared champion and runner-up, opened and reloaded the final match feed, then returned via the correct edition. Night stayed out of these listings.
- **Limits.** The fixture uses real directory and R1/R3/R4 SQL on minimal prerequisite tables and test-only role grants. A loopback prefix proxy stands in for the hosted gateway. Unrelated dashboard queries such as notification preferences and Copilot messages encountered absent fixture tables. The suite covers tournament behavior only. Full dashboard regression remains outside this fixture. No real credentials, external messages or provider operations were needed.

## Acceptance audit

Local evidence and remaining gaps are separated below. Integration numbers refer to PRD §11.2. Browser evidence refers to §11.3. The go/no-go gates in §§12–13 apply across all rows.

| PRD requirement | Verified locally | Gap or release check |
| --- | --- | --- |
| DTL-01 · §§4–5, 11.1, 13.1 | All 42 scoring vectors including approved Q1a–Q4, turn progression, clock boundaries, replay and invalid commands | V1 and V2 require physical adjudication and timed drills |
| DTL-02 · §8, integration 1, 2, 3, 7 | Unique link under overlapping activation, independent session identities and grants, saved preview, retries, draw replacement guard, bye, forfeit, assignment conflict and advancement | Confirm actual directory identity and single-event eligibility in staging |
| DTL-03 · §6, integration 2 | Authenticated remote, tap and modifier paths, terminal confirmation, next match, wrong court, changed assignment, undo and reconnection | Installability, device replacement, real touch, screen readers and venue Wi-Fi open |
| DTL-04 · §7.1, 7.4 | Ordered 1–4 columns, winner hold, retained idle court, bracket scenes at both resolutions, stale display | Court numbers/order are fixed 1…N. No independent court renaming, reordering or visual identifiers. Confirm physical fit, clipping and 16/32-player legibility |
| DTL-05 · §7.2 | Concurrent local effects, persistent Farewell, early defense and no winner replay on recovery in tested scenes | Not every effect × reconnect combination tested. Verify on projector with reduced motion |
| DTL-06 · §7.3 | Operator-controlled championship, one focused court, winner reveal, bracket return and safety restrictions | Rehearse entry, refresh, exit and a blocked switch with real output |
| DTL-07 · §8.1, integration 3, 7 | Private-by-default initialization, capacity and consent, reviewed draw, roster paste, explicit start, review, lock and separate rerelease | Check-in and consent are operator assertions. Confirm actual room capacity, browser timezone and staffing |
| DTL-08 · §10, integration 5, 6, 8 | Published directory, project and edition archive, results and match links, masks, confirmed score/feed ordering, corrections, cursor and denial checks | Verify real hosted caches and a published legacy deployment slug. Test large feed backfill. The project page carries a rules summary. No dedicated per-session rules panel or public registration intake |
| DTL-09 · §§6.3, 9, integration 1–4, 8 | Idempotent writes, contested revision, retraction before downstream start, replay mismatch rejection, receipt retry, paper hold and sign-off | Late disputes require manual intervention. No automatic downstream stop or complete supervisor dispute workflow. Test real outages and backup restore |
| DTL-10 · optional sound | No sound dependency | Sound omitted. No release dependency |

**Integration 4 coverage is distributed.** The full HTTP runs used ordinary scoring, Immaculate, successful Farewell defense, Sitting, reassignment and correction. The separate transactional suite completed and replayed two draws covering ordinary target wins, skunk, both Immaculate positions, failed and successful defenses, byes, forfeit, time and overtime. Its time tests use controlled authoritative timestamps. An elapsed five-minute real-device game remains unverified. The [synthetic route suite](../../scripts/integration/donk-toss-routes.py) additionally simulates an acknowledgement lost after acceptance, double-tap, reload, same-ID retry and revocation.

**Dispute handling matters.** A started downstream match or signed result blocks a terminal change. The system preserves the existing finalist. A rejected correction does not itself freeze downstream scoring. The desk must immediately halt play, hold the affected active court and escalate. No supervisor should edit a locked winner in SQL. Require an agreed adjudication procedure and successful drill, or close the workflow gap and retest before electronic use.

**Capacity and connectivity.** The [browser clients](../../src/components/donk-toss/Products.tsx) poll snapshots at approximately 1.8 s for venue, 2 s for the remote and 3.5 s for the public center. The server reads session history before projecting feed windows. These are separate from the Cron scheduler. Private tables do not need Realtime publication. Measure concurrent spectator demand, long brackets, response latency, timeouts, pool use and transfer volume on isolated infrastructure before promising capacity. Access denial clears the client on receipt. Network loss can leave a stale snapshot visible until a failed refresh observes the 30-second lease expiry. Blank the physical output immediately when necessary.

## Reproduce local evidence

Use Node 24, locked dependencies, Python 3 with Playwright, Chromium and a local Docker daemon on the Unix socket. Preload `postgres:17-alpine`, `supabase/gotrue:v2.177.0` and `postgrest/postgrest:v13.0.4`. Allow loopback ports 3571–3574 and a temporary sibling build directory. Keep credentials and environment files out of the checkout. Never run the fixture SQL on a hosted project.

```sh
npm ci
npm test
npm run test:database
npm run typecheck -- --incremental false
NEXT_TELEMETRY_DISABLED=1 npm run build -- --webpack
python3 -Bu scripts/integration/donk-toss-lifecycle.py
```

For the [presentation](../../scripts/integration/donk-toss-preview.py) and route suites, run a keyless build on loopback port 3000 with `DONK_TOSS_PUBLIC_ENABLED=true npm run start -- --hostname 127.0.0.1` for the isolated exhibition. In a second terminal, run `python3 scripts/integration/donk-toss-preview.py` and `python3 scripts/integration/donk-toss-routes.py`. Set `CHROMIUM` to the browser executable if using a system installation. Use `EXHIBITION_URL` and `PORT` for other loopback ports. These two suites use exhibition or intercepted data. The lifecycle test starts its own server and makes real HTTP requests.

## Hosted verification handoff · all pending

1. **Isolate.** Confirm a separate approved staging project and its ID, URL, access list and cost. Use a fresh synthetic environment, private test client and separate Auth identities. Verify both browser and server keys point only to staging. Omit production secrets, cron, social jobs, provider connections and outbound mail. Stop on ambiguous ownership. No public deployment is authorized.
2. **Check the real schema.** Record PostgreSQL and PostgREST versions, reviewed directory prerequisites and migration history. Check the actual base project/profile policies and official edition views before R1, then the R3 and R4 additive migrations. Do not copy local role shims. Verify recovery in a separate isolated restore before changes to retained data. The [read-only preflight](../../scripts/integration/donk-toss-staging-check.sql) returns 29 metadata checks, locally 29/29. Record all rows. Treat any error or false as a stop. Confirm separately that the private schema is absent from the exposed schema list, gateway caches are current and service credentials remain server-side.
3. **Verify R1.** Review the [official ANE source](https://www.anthronewengland.com/) against the existing staging occurrence and provenance. Reject a mismatched source, approve the correct facts in place twice and record unchanged edition ID and personal plan counts. Race two activations and check a single link. Test sibling sessions, other edition, standalone project, scoped edit, role withdrawal, cancelled edition and private reactivation with real Auth and PostgREST. Test callback return with an isolated mail sink.
4. **Verify isolation.** Use separate admin, assigned and unassigned editor, referee, replacement, viewer and signed-out contexts. Verify public views, private tables, RPC paths, wrong IDs, role changes and expired tokens. With coverage enabled withdraw each ancestor, audience, visibility and broadcast separately. Check directory, both page paths, deep link, API windows and already-open clients. Require 404 with no identifying content on denied tournament endpoints and private no-store responses. Check projector access independently, then revoke operator and output. No authorized session may authorize a sibling.
5. **Rehearse load and recovery.** Repeat the 3+1 draw exercise, four active courts, duplicate and conflicting commands, historical equality, late correction, lost receipt, paper workflow and long-feed recovery. Run with expected spectator volume. Record redacted outcomes, latency and any failed requests. Replay the recovered snapshot in isolation and compare all scores, winners, receipts and advancement. Revert to paper if uncertainty remains. Preserve evidence and accepted records for investigation.
6. **Record the decision.** Log build SHA, staging reference, verification time, operator, row-check results, incident IDs and retest evidence. Complete both physical checklists, including V1–V3, with non-developer officials. Require zero unresolved score differences, duplicate effects, unauthorized mutations or cross-session reads. Obtain owner sign-off on the exact schedule, identities, age policy, rules, final clock, court count, fallback and freeze date. Release and any production action require separate authorization.

**Stop procedure.** Blank misleading output, stop broadcast and venue mode, secure devices, preserve signed history and maintain one authoritative paper record. If an approved build later needs rollback, withdraw its routes or restore the prior reviewed application while retaining the journals and database. Investigate against an isolated copy. Do not rewind a shared database or replay unresolved submissions blindly.
