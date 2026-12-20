# R4 · Furry Donk Toss Live

**Current on this branch, pending hosted and venue verification.** [PRD v1.3](https://github.com/duskdawolf/Dusk-Dashboard/blob/fbb7725adc950a30d24461930402efa15635c020/docs/features/Donk-Toss-Live-PRD.md) governs the product. [R2](donk-toss-scoring.md) still owns scoring and replay at v1.2. [R3](donk-toss-operations.md) owns initialization, assignments, receipts, advancement, paper recovery and sign-off. This change adds presentation and venue authorization. It creates no new deployment, score ledger or publication queue.

## Try it without any live data

For an isolated R5.1 exhibition only, set `DONK_TOSS_PUBLIC_ENABLED=true` on the local test server. The [release switch](donk-toss-deployment.md) defaults closed. Open `/donk-toss/preview`. Pick a court, trigger **Immaculate**, wait for Farewell, then choose **Defend**. Try **Sitting** on a second court before the first reveal ends. **Final** focuses the championship. **Sitting** there shows the champion reveal and returns to the bracket. The scene selector includes an idle mat, overtime and paginated 16/32-place draws. Reset returns to four courts.

Switch between **Arena**, **Referee** and **Live Center** to inspect the same exhibition. The wireless icon simulates a dropped court. Changing scenes and some demonstration shortcuts (including Skunk) load a new synthetic situation. The preview stores a bounded script in this tab. Its [stateless endpoint](../../src/app/api/donk-toss/preview/route.ts) replays it with the real rules, synthetic aliases, local IDs and a simulated clock. It cannot address an actual session or write a score. No Supabase or provider connection is needed.

## Operate a session

1. Use `/dashboard/donk-toss` and follow the [R3 setup](donk-toss-operations.md). Check the selected edition, session, time, audience, aliases and physical court order. Match starts and public coverage remain explicit. Only enable the projector in a room authorized for that session.
2. Under **Venue display**, choose automatic arena, bracket, standby or championship, set the winner hold (3–20 seconds) and confirm. Open the projector on a dedicated, **signed-in, operator-controlled** browser. Enter browser fullscreen. Use a separate output window and never mirror the control desk. The session URL alone grants no access. The signed-in computer carries the operator's normal authority. Keep it physically controlled and sign out after use.
3. Each assigned referee opens `/donk-toss/referee`, optionally installs the web app and picks their own court. The remote follows that assignment. It shows the confirmed revision and keeps pending throws separate. Miss sends immediately. Ordinary landings open modifiers. Choose any applicable interaction, then confirm. A terminal ruling requires confirmation. Pause, resume and undo require a reason. A downstream lock requires supervisor review.
4. Court 1 is audience left. All configured slots retain their positions. Idle slots show upcoming bracket context. With no active courts, the bracket cycles pages automatically unless the operator selected standby. Championship requires a started final and no other active game. Select **Automatic arena** to exit. **Off** withdraws venue access. The database rejects modes that would hide a running match, and the client falls back to arena if play starts. A reviewed replacement draw resets display approval.
5. Complete replay and sign-off in Master Control. Check published results separately. Audio is omitted. All cues are visual, with reduced-motion support.

## Read boundaries

| Surface | Required authority | Returned information |
| --- | --- | --- |
| `/api/donk-toss/venue` | Verified dashboard identity, caller-scoped session read, R3 operator check for an admin or the assigned editor, active verified project link, accepted scheduled session with known audience, confirmed draw and enabled venue mode | Shared alias-filtered bracket, score, turns, clocks, plays and display settings. Private or restricted sessions can be shown in the room. |
| `/api/donk-toss/live` | R1 public session view and fresh R3 public snapshot. Requires published ancestors, public all-audiences session and explicit broadcast approval. | Public scoreboard and bounded feed. A direct match link, cursor or operator cookie cannot bypass the checks. |
| `/api/donk-toss/directory` | Intersection of caller-visible R1 public rows and the new SQL listing with verified edition, broadcast and initialized draw | Eligible session summaries grouped by edition link. An optional published deployment slug supplies the canonical return link. |
| `/api/donk-toss/court` | R3 assignment, authenticated referee and current court. Writes also require assignment generation, match, revision, pinned rules and unique request ID. | Assigned game, referee controls and acknowledgement. No spectator or projector writes. |

Shared screens use [one projection](../../src/lib/donk-toss/projection.ts). Unconsented entrants appear by seed. Private commands, referee IDs, notes and raw receipts are excluded. The venue toggle never sets broadcast, visibility or audience. A generic 404 clears unavailable data. Protected reads use private, no-store responses and revalidate access during polling. Public pages render a shell before authorized data arrives.

The permanent `/donk-toss` archive groups live, upcoming and completed sessions. `/donk-toss/deployments/[linkId]` groups one activation. The existing deployment page embeds the edition module when it has a canonical edition ID. `/donk-toss/editions/[editionId]` also works without a personal deployment. `/donk-toss/live/[sessionId]?match=[matchId]` selects a match in the same tournament center. Results include the champion, runner-up, bracket, methods and confirmed scores when available. A bye has no synthetic score.

## Failure rehearsal

- Single in-flight, uncached polls run about every 1.8 seconds on the projector, 2 seconds on the remote and 3.5 seconds on the Live Center, plus request time. Hidden tabs slow down. Reconnect and resume revalidate. Changes appear on the next successful poll. A lost connection marks the last known scores stale and blocks remote entry. A subsequent failed poll after 30 seconds clears the stale board. A disconnected display cannot learn of revocation immediately. Blank the physical output immediately if room eligibility changes.
- Fresh loads and reconnects establish a baseline. The projector animates only newly observed acknowledged transitions, scoped by session, court and match. A superseded animation yields to current play. Spectator history merges by stable event ID and sequence. Users can pause following, filter, load older plays and resume. Network gaps trigger backfill. No raw action subscription or client scoring relay is used.
- An unacknowledged submission remains in session storage with the original ID and revision. Reload the same tab, compare the current game and receipts, and retry only an unchanged assignment and revision. An already recorded ID clears the pending prompt. No background resubmission. Closing the tab or losing the device can lose local input. Use server receipts and a newly assigned device before continuing.
- If reconciliation fails, freeze that court, note the last confirmed score and revision, number each paper throw with two officials, compare receipts, and enter only missing actions with supervisor oversight. Replay and compare scores and bracket before explicit restoration. The service worker supplies offline instructions for referee navigation only. It never caches session content or queues writes.

## Verification and release gates

Apply [the additive display migration](../../supabase/migrations/20261220_donk_toss_display.sql) after the R1 and R3 prerequisites in an isolated database. It adds two fields on the existing tournament, an approval reset trigger and two server-only functions. Check application grants, role denial and the PostgREST schema reload. To withdraw, turn displays off and revert the application to R3. Leave the dormant additive schema and accepted receipts in place for a reviewed forward fix.

| Check | Scope |
| --- | --- |
| `npm test` | Existing contracts including S01–S42, plus synthetic scenes, deterministic replay, provisional points, corrections, independent courts and invalid inputs |
| `npm run test:database` | Network-disabled PostgreSQL 17. Real migrations and RPCs with local identity and SDK fixtures. Includes concurrent writes, both completed tournaments and publication boundaries. |
| [Restricted projector test](../../scripts/integration/tournaments.test.mjs) | Start with a public broadcast and an enabled projector. Change audience alone, then test private visibility separately. Operator sees the same final, 2–0 score, masked opponent and two-point play. Wrong operator and anonymous projector fail. The anonymous view, directory, public snapshot, match and feed windows exclude the session even with a stale outer eligibility row. Switching output off revokes the operator display. |
| `npm run typecheck -- --incremental false` and `npm run build -- --webpack` | Full local application build |
| `python3 scripts/integration/donk-toss-preview.py` | Local Chromium exhibition at 1280×720 and 1920×1080, all court counts, simultaneous effects, recovery, championship, mobile controls, corrections and spectator tabs |
| `python3 scripts/integration/donk-toss-routes.py` | Full local application with intercepted synthetic API responses. Three historical sessions over two editions, navigation, deep links, revocation, stale display, reconnect, double tap and interrupted remote retry |

The optional browser scripts require Python Playwright and Chromium. Start a local build on port 3000 without external keys. Set `CHROMIUM` for a system browser. The browser fixtures exercise presentation. Only the database suite checks SQL authorization.

**Release remains gated.** Preserve [R1 hosted checks](project-sessions.md) for the official directory occurrence, source approval, real Auth, grants, RLS and PostgREST. Verify R3 and R4 in staging with actual operator, referee and anonymous sessions. Confirm publication and age policy, room controls, rules, timing and staffing. Test venue connectivity, back-row readability, real iOS and Android installation, VoiceOver and TalkBack, reassignment, load and two complete on-site rehearsals including paper recovery. Require zero unresolved scoring or access discrepancies before operator approval. Use paper operation if the gates fail.
