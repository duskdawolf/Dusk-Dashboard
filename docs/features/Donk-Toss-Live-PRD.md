# Dusk Induskries · Special Projects Division
# Furry Donk Toss Live — Product Requirements Document

**Version:** 1.3 — public-safe implementation copy; owner-confirmed scoring rulings for R2–R4 · **Date:** 2026-12-17  
**Product owner:** Dusk Induskries Special Projects Division  
**Release target:** Planned ANE 2027 deployment (two independent sessions; not a public schedule announcement)  
**Status:** Product direction and five previously unresolved scoring rulings approved by the owner on December 17, 2026. Remaining operational and physical-adjudication checks in section 13 are rehearsal/release gates. This document authorizes a development specification, not production changes, data resets, live publication or external sends.

> Public-safe documentation copy. Private operational identities, exact proposed session schedules, room assignments and session-specific audience details are omitted. Scoring rules, all acceptance vectors and functional requirements remain authoritative. This is not a live event announcement.

> v1.3 enhancement for R3/R4: independently initialized tournament deployments, adaptive live bracket presentation and spectator play-by-play. Scoring rules and the 42 R2 acceptance vectors are unchanged from v1.2; R2 does not need to restart.

## 1. Product and objectives

Furry Donk Toss is the permanent Special Projects Division initiative. Donk Toss Live (DTL) is its reusable tournament operations and spectator broadcast software. The product must run both independent ANE tournament sessions and support any number of independent tournament deployments at any future convention or supported event edition, without creating distinct applications or copies of edition information.

At ANE, the software should enable four activities simultaneously: hosts manage a tournament; referees score matches from phones; a projector presents the competition as a live sports production; attendees follow approved scores and brackets from the convention's public experience.

The product is deliberately not a comprehensive sporting-event management platform. The referee records observations; the engine determines whose turn it is, the score, the match state and winner. The operator manages exceptions and the show, not arithmetic.

### Success criteria

- Typical preliminary matches aim for 4–6 minutes. A five-minute match clock plus completion of an in-progress round and any eligible response controls overruns; ties can still extend the match.
- Referees use a one-handed, phone-first interface. A miss requires one tap. A normal toss requires selection, optional modifiers and confirmation; no manual player selection or math.
- One projector supports 1–4 simultaneously configured physical courts, without shifting tiles when a match ends.
- A successful retry or reconnect never awards points twice. No referee controls another assigned court or tournament without authorization.
- Each ANE session completes independently. Scores and the bracket can be reconstructed from an authoritative action history; the public display agrees with the confirmed result.
- The event remains operable on numbered paper score sheets if the electronics fail.

## 2. Scope and delivery order

### ANE v1.0 requirements

| ID | Capability | Priority |
|---|---|---|
| DTL-01 | Versioned deterministic scoring and special-state engine | Required |
| DTL-02 | Independent tournament sessions, entrants, single-elimination bracket, courts, assignments, match advancement | Required |
| DTL-03 | Mobile referee remote (responsive PWA), contextual toss input, confirm, undo, connection status | Required |
| DTL-04 | Fullscreen 16:9 broadcast display, scalable horizontal 1–4-court layout, live scores, turn, clock and adaptive live bracket | Required |
| DTL-05 | Court-local score, Immaculate, Farewell, successful defense, Sitting, Skunk, Overtime and winner treatments | Required |
| DTL-06 | Explicit fullscreen Championship Mode | Required |
| DTL-07 | Mission Control tournament deployment initialization, player entry, bracket generation and protected result review | Required |
| DTL-08 | Public, read-only scores, live bracket, play-by-play, full tournament archive and bidirectional project/deployment navigation through publication-aware modules | Required integration slice |
| DTL-09 | Confirmed-state recovery, idempotency, authorized correction and paper fallback | Required |
| DTL-10 | Optional sound effects, if rehearsed and venue-approved | Desirable; not a release blocker |

Defer accounts for spectators, native iOS/Android apps, elaborate player profiles, advanced analytics, licensing, a local-network backup synchronization server, complex bracket formats, QR referee pairing and broad public-site redesign. If time is tight, prioritize reliable scoring and basic display states over ornamentation. Never let unrelated Dusk Induskries migrations delay tournament readiness.

## 3. Integration with Dusk Induskries

Use the same Next.js application, Vercel hosting, Supabase database and authentication, consistent with Phase 0 Revision 2 (GitHub `16bf1a1`) and the R0/R1 contracts. No Make dependency in the scoring path. Use the actual R1 schema and domain APIs, not duplicate replacements introduced just for DTL.

```mermaid
erDiagram
    CONVENTION_SERIES ||--o{ CONVENTION_EDITION : identifies
    SPECIAL_PROJECT ||--o{ PROJECT_DEPLOYMENT : activates
    CONVENTION_EDITION ||--o{ PROJECT_DEPLOYMENT : hosts
    PROJECT_DEPLOYMENT ||--o{ SESSION : schedules
    SESSION ||--o{ COURT : configures
    SESSION ||--o{ ENTRANT : registers
    SESSION ||--o{ MATCH : contains
    MATCH ||--o{ MATCH_ACTION : records
    COURT o|--o{ MATCH : stages
```

- One permanent Furry Donk Toss project, one canonical project–edition relationship per activated edition, and one or more independent tournament session records under that relationship. ANE 2027 has two initial tournament deployments; this is not a maximum, and all supported convention/event editions may have any number, including just one. A project session does not require a personal deployment/prep record. Do not duplicate the convention's official name, dates, location or edition ID in tournament records.
- An individual session, presented to operators as a **tournament deployment**, owns its own stable identifier, display name, tournament format and pinned approved rules version, registration policy, session-specific schedule, courts, entrants, bracket, result state and visibility. No shared match/action stream between sessions. In R1, the project–edition activation relationship is the existing project deployment record; do not change its uniqueness. A tournament deployment is an independently addressable child session, not a second copy of the activation or edition. Use the same model for every supported event edition, not an ANE-specific exception. Distinct special projects may also activate separately for the same edition.
- Existing contextual workspaces remain canonical: permanent project → all editions; convention edition → linked, activated projects; project deployment → its sessions. Use existing route conventions and stable identifiers identified by R1. A workspace is not an extra database row. Both the Donk Toss Special Projects page and the convention/event deployment page must link to the same canonical Donk Toss deployment and session-result views (section 10); do not duplicate result records to support navigation.
- Mission Control operates the sessions from the project-deployment context. The referee and display use focused session/court URLs without unrelated dashboard navigation. Public pages compose safe, published modules through the project capability registry.
- The planned deployment contains two independent tournament sessions. Session names, exact schedule, room assignments and audience eligibility are deliberately omitted from this public-safe specification; verify organizer-approved values before entering or publishing them. They are configuration, not hardcoded frontend strings.
- Existing protected publishing graph, provider receipts, accounts, directory and integrations must remain untouched by DTL work. New tournament results are never disposable legacy data. No production reset, destructive migration or public launch without distinct review.

## 4. Tournament format and timing

### 4.1 Approved ANE baseline

| Setting | Preliminary matches | Grand final |
|---|---|---|
| Tournament structure | Head-to-head single elimination | Last two surviving entrants |
| Target score | 11 | 15 |
| Winning margin | 2 | 2 |
| Skunk | 7–0 | 7–0 |
| Match clock | 5 minutes | Untimed if the schedule permits; timed fallback selectable before play |
| At expiry | Finish current round; higher score wins; a tie starts sudden-death cancellation rounds | Same rule if timed |
| Special wins | Sitting, Immaculate with Farewell response, skunk | Same |

The scorer uses a versioned rules configuration; match target, winning margin, skunk threshold, and timing policy are configurable by stage. Do not allow changes to a commenced match's approved rules. Track actual duration independently of scheduled slot. A target score alone does not bound match duration.

**Suggested operational defaults:** a referee chooses the initial thrower at match start; the operator chooses a feasible number of entrants and 1–4 courts. Provide random seeding, manual seeding and explicit byes only if needed for the initial single-elimination flow. Allow a host-approved five-minute final clock if the session is running late, set before that match starts. Do not automatically alter a running match's winning target or clock.

### 4.2 Capacity planning

Each confirmed round of a single-elimination bracket must finish before its dependent round starts. Given `N` entrants (power of two) and `C` courts, a conservative synchronized-wave estimate is the sum, over all rounds, of `ceil(matches_in_round / C)`. Add transitions and event overhead. For an illustrative 105-minute scheduling budget, use a 25-minute planning reserve. These are example capacity assumptions, not a published schedule.

| Entrants | Courts | Synchronized match waves | At 5 min/wave + 25 min overhead | At 6 min/wave + 25 min overhead |
|---:|---:|---:|---:|---:|
| 16 | 2 | 8 | 65 min | 73 min |
| 32 | 2 | 16 | 105 min | 121 min |
| 32 | 3 | 13 | 90 min | 103 min |
| 32 | 4 | 9 | 70 min | 79 min |

These estimates include transitions in the per-wave duration and do not guarantee a longer grand final fits. Timed practice matches and the approved room/court layout determine practical entrant capacity. Do not assume four courts are available merely because the display can support them.

### 4.3 Proposed clock behavior (verify in rehearsal)

- The server owns match start/expiry timestamps and any authorized pause/resume actions. A client computes a visual countdown from timestamps and time synchronization; it never awards a win based on its own timer.
- At expiry, no new ordinary regulation round begins. Complete a round that already began, including any required Farewell response. Then evaluate the rules and, if no special/normal win has occurred, award the higher score or enter overtime if tied. If expiry occurs between rounds, resolve at that boundary.
- In overtime use complete cancellation rounds; the first round yielding a positive net award decides the winner, regardless of the standard win-by-two margin. Equal rounds repeat, and instant/Farewell rules still apply. The overtime state is distinct from a Farewell and a Sitting win.
- Pause the clock only by an explicit, logged official action for a legitimate interruption. An Immaculate presentation does not itself pause the timer; a mandatory Farewell response is protected by round-completion semantics. Animation never controls scoring or timing.

## 5. Rules engine

Baseline source: the original Donk Toss trial rulebook, including the first-vs-second-throw Farewell interpretation chosen for the trial. This PRD supersedes its 21-point/13–0 baseline for ANE tournament play and adds match timing as approved above. The owner-confirmed scoring clarifications in section 13 supersede any ambiguous trial-kit wording; do not infer values from promotional copy.

The software records the referee's determination of a legal, final resting position. Physical safety, mat contact, legal grip, line, rotation and retrieval rules remain supervised by the referee. An illegal toss or non-scoring landing is recorded as a miss/zero with an optional ruling reason. No automated motion recognition or image adjudication is required.

### 5.1 Ordinary scoring

| Observation | Base result |
|---|---|
| Miss / no score | 0 |
| Feet Down | 2 |
| Snout Down | 3 |
| Center/Middle Hex (modifier) | Multiply ordinary base value by 2 |
| Style (modifier) | Add 1 after the hex multiplier |
| Immaculate (upside down) | Potential immediate game-winner with Farewell response |
| Sitting Donk (butt and tail) | Immediate game-winner; no Farewell |

For ordinary valid scoring outcomes calculate `value = base × (hex ? 2 : 1) + (style ? 1 : 0)`. No hex or style can turn a miss into points. Do not offer those modifiers on instant/special outcomes unless a future approved rules version specifies otherwise. There is no separate “Perfect” outcome.

Normally each player makes one toss per round. After both tosses and any adjudicated ordinary special interactions are complete, calculate net cancellation: only the higher value scores the difference. Identical values award no points. The player who scored opens the next round; if nobody scored, preserve the previous round order. Persist individual observations, evaluated values, resolution and reason. Do not add provisional toss values directly to the running match score.

Evaluate ordinary terminal rules at a completed round: skunk (leader reaches or exceeds the threshold with opponent still at zero, including a jump from 5–0 to 8–0), then target and minimum lead. A match ended by a special win records its win method rather than inventing a point total. The special win can occur regardless of current score or preliminary target.

### 5.2 Leaner and Knock-Out

Both are context-sensitive second-player interactions with the first Donk; make them available only when relevant. The following arithmetic is owner-approved as of December 17, 2026. The referee identifies the valid physical interaction; the engine calculates the result.

**Ordinary Leaner — full additive theft**

A Leaner must be a scoring Donk supported by the opponent's scoring Donk. Evaluate each Donk's ordinary value, including each throw's own hex and style modifiers, before the theft. Transfer the first Donk's entire computed throw value to the second Donk, **in addition to** the second Donk's own computed value, and set the first Donk's round value to zero. Never steal points already on the running match scoreboard, multiply transferred points a second time, or apply a second style bonus to the transferred value. Resolve cancellation normally using the adjusted values.

For opening player P and second player Q, with ordinary values p and q:
- adjusted P value = 0;
- adjusted Q value = q + p;
- Q gains q + p running points at round resolution, with next opener Q if the match continues.

Example: first Donk snout down (3); second Donk feet down (2) with a valid Leaner. Adjusted values 0 and 5; second player gets +5. If the first Donk instead had snout + middle hex + style (7), the second Donk's feet-down Leaner gives +9 (2 + 7). Both Donks' own modifiers are evaluated independently. A valid Leaner during the opening player's Immaculate Farewell is a defense, not ordinary additive theft: restore the pre-round score without any transfer.

**Ordinary Knock-Out — rescore final positions**

A Knock-Out may occur when the second player collides with the first Donk. For an ordinary scoring interaction, it is successful only if the attacking Donk finishes in a scoring position. On success, replace both Donks' provisional round values with their ordinary values based on their actual final resting positions and applicable modifiers, then apply normal cancellation. A displaced Donk is not automatically disqualified or reduced to zero; it scores zero only if its final position is non-scoring. For the first Donk, the referee records the revised ordinary landing and whether its final position qualifies for the middle hex; style is a throw-specific observation, not a reward for being displaced (see rehearsal check in section 13). If the attacking Donk fails to score, award it zero and preserve the first Donk's original computed value, including earned modifiers, irrespective of displacement.

Example: first Donk originally snout down (3); the second Donk knocks it into feet-down position and also lands feet down. Re-evaluate both as 2 and 2; cancellation yields no points. If the first Donk ends non-scoring and the attacking Donk earns 2, the attacker scores +2. If the attacker instead fails to score, the first Donk retains its original 3.

Do not offer a Knock-Out during either Farewell response. Persist original and final observations, applicable modifiers, the official's interaction ruling and resulting round values for deterministic replay. The ordinary Knock-Out calculation does not replace the separately defined Immaculate or Sitting ruling for the active thrower. If an unusual physical interaction is not covered by these rules, pause for referee adjudication rather than inventing a terminal result.

### 5.3 Immaculate Donk — Farewell state machine

An Immaculate result does not immediately finalize a victory. Enter the `farewell_pending` state, preserve the pre-Immaculate running score, identify the attacking player, response player and permitted response outcomes, and emit a court-scoped broadcast event.

**When the opening player lands Immaculate:**

1. Leave their Donk on the mat.
2. The second player's normal toss acts as their one Farewell response. A qualifying Immaculate or Leaner defends successfully. A Sitting Donk by the responder wins immediately under the approved Sitting exception.
3. A successful defense restores the prior confirmed score and resumes normal play. An unsuccessful response awards the original Immaculate player the match.

**When the second player lands Immaculate:**

1. Clear the mat; any ordinary provisional toss in that round is not awarded.
2. The opening player receives one additional Farewell Toss. With the empty mat, only Immaculate is a qualifying defense. No Leaner or Knock-Out is available. A Sitting Donk by the responder wins immediately.
3. A successful defense restores the prior confirmed score and resumes normal play. An unsuccessful response awards the original Immaculate player the match.

The trial kit says to continue after a successful defense, not start an endlessly alternating Immaculate response sequence. Owner-approved rule: because the round awarded no net points, preserve its original opener on continuation, even when the second player threw the Immaculate. This applies to every successful defense, including overtime. If regulation time has expired, resolve the tied/non-tied restored score at the round boundary, consistent with the clock rules.

In both Farewell forms, a non-qualifying legal landing or miss is an unsuccessful response. The official selects the observed result and confirms a terminal ruling where appropriate. The referee cannot manually award a second Farewell Toss or apply ordinary cancellation in this state.

### 5.4 Sitting Donk — Sudden Donk

A Sitting Donk is an immediate win. No Farewell, no ordinary cancellation and no other throw. This applies to an ordinary throw, a Farewell response, and clock overtime. Call it Sitting Donk or Sudden Donk in the presentation; never confuse it with time-expiry sudden death. The final score is the last confirmed running score with win method `sitting` and the winner's identity. Require confirmation of this terminal observation so an accidental tap cannot advance the bracket silently.

### 5.5 Domain states and reducer boundary

```mermaid
stateDiagram-v2
    [*] --> Ready
    Ready --> FirstThrow: Start match / choose opener
    FirstThrow --> SecondThrow: Ordinary or miss
    FirstThrow --> Farewell: Immaculate
    SecondThrow --> Farewell: Immaculate
    FirstThrow --> Complete: Sitting
    SecondThrow --> Complete: Sitting
    SecondThrow --> ResolveRound: Ordinary round completed
    ResolveRound --> FirstThrow: Continue
    ResolveRound --> Overtime: Clock expired and tied
    ResolveRound --> Complete: Valid victory
    Farewell --> FirstThrow: Successful defense; no score
    Farewell --> Overtime: Successful defense; expired and tied
    Farewell --> Complete: Failed defense / Sitting / timed leader
    Overtime --> Complete: First decisive round or special victory
    Overtime --> Overtime: Tied round / defended Immaculate
    Complete --> [*]
```

Diagram is conceptual: pause/review overlays retain the underlying progression; overtime itself still has first/second throw and Farewell substates. On a defended Immaculate within overtime, return to overtime. Model turn phase and match phase explicitly rather than collapsing them into one UI enum.

Use a pure, deterministic, version-pinned TypeScript reducer, with typed input and an immutable accepted-action record. Given the initial state, rules, and ordered accepted actions, replay must yield identical score, turn, outcome, and bracket-relevant winner. Neither clients nor display trust a user-supplied score delta or player turn. Server validates input against the current version and rules and applies the reducer's result transactionally. Store a current-state projection for fast reads, not a separately editable scoreboard. Use server-supplied authoritative expiry evidence as an input for deterministic clock replay, not current wall-clock reads inside the reducer.

## 6. Referee Remote

### 6.1 Primary interaction

- Display court number, current match, competitors and their last confirmed running scores, current round, clock, next thrower and connection status at a glance. Show a clear turn cue (name plus arrow/text), not only color.
- On every throw, automatically target the correct competitor from current match state. Referees do not choose who scores, enter points, select rounds or toggle the next player.
- Large actions: **Miss**, **Feet Down**, **Snout Down**, **Immaculate**, **Sitting Donk**. No “Perfect” button. A miss commits in one tap with a visible acknowledgement and accessible undo.
- Immediately after an ordinary landing selection, show two optional toggle controls: **Middle Hex** and **Style**. Both default off. Show calculated provisional value and a clear confirm button. Contextual Leaner/Knock-Out controls appear only when the relevant opponent Donk and throw phase permit them; do not require navigation to unrelated menus. For a Leaner, calculate full additive theft from the recorded values automatically. For a successful Knock-Out, request the first Donk's final landing and applicable modifiers; if the attacker missed, preserve the first Donk's original value automatically. Never require the ref to enter a score or compute the cancellation.
- Each input has a visible pending, acknowledged or rejected state. Only an acknowledged action advances the canonical turn. Avoid double submission; prohibit scoring from a stale version until the referee reconciles/reloads. No loss of an unacknowledged input on accidental screen refresh.
- After a normal round, indicate round dead / retrieve Donks and automatically identify next opener; do not ask the referee to manually calculate cancellation. A pause/review control preserves current state and allows safe court management.

### 6.2 Contextual special interface

| Mode | Required referee view |
|---|---|
| Ordinary first throw | Outcome buttons; no opponent-dependent special controls |
| Ordinary second throw | Outcome buttons; valid Leaner/Knock-Out options |
| First-throw Immaculate response | `FAREWELL TOSS`; correct responder; rule: leave mat unchanged; Immaculate, Leaner, Sitting, unsuccessful response |
| Second-throw Immaculate response | `FAREWELL TOSS`; correct responder; rule: clear mat; Immaculate, Sitting, unsuccessful response; no Leaner or Knock-Out |
| Successful response | Confirm defense; show restored score and next opener; no added points |
| Clock overtime | Explicit sudden-death label; ordinary turn buttons and applicable special outcomes |
| Match complete | Winner, method, final confirmed score, next-match instruction; no further scoring input |
| Disconnected/stale | Last acknowledged state, pending action if any, reconnect/reconcile or manual-mode instruction; no false success |

Show referee-friendly action labels, clear contrast, ordinary touch targets and no hover-only interactions. Minimal initial pairing via existing Auth and scoped assignment (an installable PWA, not app-store software). A referee should be able to select their assigned court once, then automatically receive the next match assigned to that court. Support reassignment and revocation; refresh permissions server-side on every action.

### 6.3 Corrections and authority

- Quick undo of the last acknowledged action is a real domain command, not frontend-only score subtraction or deletion. Recompute prior turn and any special match state through auditable replay/compensation.
- When a terminal action or its correction impacts a downstream match already under way, freeze the affected result and require a supervisor to adjudicate. Never silently replace a finalist after play begins.
- Require confirmation for terminal outcomes and retain reason for administrative corrections, forfeits, time pause/resume, or disputed results. The engine rejects a command from the wrong court, session, referee, match or version.

## 7. Broadcast Display — product design, not a debug readout

This is a projector-first, audience-facing interface. Visual style: dark, high-contrast sports presentation with orange/purple Donk accents, large score numerals, large readable aliases, discreet Dusk Induskries/Furry Donk Toss branding, no admin navigation. Confirm readability from the back of the actual room using the convention's projector and aspect ratio.

### 7.1 Spatially adaptive court layout (required)

**From the spectators' viewpoint**, Court 1 is the leftmost physical court; subsequent numbered courts proceed right. The projector behind the games mirrors that ordering. The operator configures a session's physical court count, numbers, display ordering and optional visual identifiers before play. An individual match is assigned to one physical court.

| Configured courts | Arena Display |
|---|---|
| 1 | One full-width match scoreboard |
| 2 | Two equal-width columns, left to right 1–2 |
| 3 | Three equal-width columns, left to right 1–3 |
| 4 | Four equal-width columns, left to right 1–4 |

Never use a 2×2 grid in the projected Arena mode; this breaks direct mapping to the physical courts. In narrow columns, stack player labels/values vertically inside the same tile rather than compressing them until unreadable. An unrelated spectator phone layout may stack whole court tiles vertically in numeric order for mobile readability.

**Layout depends on configured court slots, not active match count.** A completed, idle or disconnected court retains its position. Do not shift Court 3 into Court 2's space when Court 2 finishes. Changing the physical layout is an explicit operator operation; do not silently reorder based on match standings or connection state.

Each tile includes court number, match/round or upcoming match, both public display aliases, last confirmed scores, current thrower, match clock (or untimed/overtime cue), a concise match status and visible stale state. Make scores/names the dominant information. Display actual vs pending points separately, or omit pending points if it would confuse spectators. A court's last confirmed scores stay visible if network connectivity drops.

### 7.2 Court-local event treatments

All presentation events are derived from a uniquely identified acknowledged domain transition. The presentation event must remain associated with its session, court and match. In multi-court mode, it animates within the affected court's tile while other courts continue to display and update. Never take over the entire screen for a preliminary court's moment while other matches are running. Simultaneous independent moments can render at once.

| Event | Presentation | Duration/persistence guidance |
|---|---|---|
| Ordinary round score | Brief score-number pop and net `+N` announcement for scoring competitor | Approximately 0.5–1 s |
| Immaculate | Dramatic purple/gold “IMMACULATE DONK!” reveal; show potential winner | Approximately 2–3 s; then Farewell mode if still pending |
| Farewell pending | Purple/gold `FAREWELL TOSS` treatment with responding alias, previous confirmed score, paused-decision cue and one-toss stakes | Persist until authoritative response resolution |
| Farewell successful | “STILL ALIVE!” reveal; show restored score and continuation | Approximately 1–2 s, then current state |
| Sitting | Gold `SITTING DONK!` / `SUDDEN DONK!` reveal, explicitly identify winning player | Approximately 2–3 s, then match winner |
| Skunk | Distinct `SKUNK!` treatment and winning alias | Approximately 2–3 s, then match winner |
| Match point | Subtle label only if the engine can correctly determine a possible next-round win; no speculatively misleading claim | While applicable |
| Clock overtime | `SUDDEN DEATH` with equal running score, turn cue and explicit overtime status | Persist until resolution |
| Standard win / Farewell failed | Winner reveal and actual final score/win method; then transition to updated bracket/next match without changing court position | Hold for a readable, operator-configurable interval; assigned/started next match takes precedence |
| Court idle | Compact live bracket and `NEXT UP` with upcoming competitors if known; no invented score | Until match starts |
| Disconnected | Visible `SCORE STALE` and last confirmed data, without a fake live indication | Until fresh acknowledgement/snapshot |

Timing suggestions are presentation defaults, not scoring rules. The authoritative state always takes precedence: if a Farewell resolves before its introductory animation finishes, render the current resolved state rather than freeze on outdated instructions. Deduplicate animations by stable event ID; reconnect, refresh and historical replay must not produce celebratory effects as though a past action just happened. Use one-shot restrained animations, high contrast, no strobing, and respect reduced motion; do not make a referee wait for an animation to finish to score the next action.

Optional sound: one designated broadcast output only, master mute/volume controls and a user action to enable sound. Use original or licensed short cues only; no copyrighted music assets without approval. Prevent audio from stacking uncontrollably when several courts score. Sound must not be required to understand or operate the system. Default muted until the host enables it after venue approval/rehearsal.

### 7.3 Championship Mode

Provide an explicit Mission Control switch to focus the entire projection on the grand final when other tournament play has concluded or the operator confirms no other active court will be obscured. Identify the physical court hosting the final even in fullscreen. Render its 15-point target and configured timing, names, turn, scores, and all local moment treatments at full size. On championship victory, celebrate the winner with confetti and champion reveal; show the runner-up and actual result/win method once finalized. Do not auto-promote a preliminary match or silently hide other active games.

Provide a deliberate exit/return to arena layout. A display refresh should restore the selected mode (where safe), the court mapping and current authoritative snapshot, not accidentally re-start the show.

### 7.4 Adaptive live bracket mode (required)

- **No active matches:** automatically use the full projector for the session's live bracket, including completed match scores/win methods, advancing players, forthcoming matchups and the path to the final. Before the first match show the initialized bracket; between waves update it immediately from the confirmed bracket projection; after the championship reveal show the final bracket and champion. For larger fields paginate or focus on current/upcoming rounds with an explicit round/page indicator instead of unreadably tiny text. If not yet initialized, show a truthful standby state, not a placeholder bracket presented as live.
- **Some courts active:** keep all configured court tiles in fixed left-to-right physical order. An empty mat/idle tile becomes a compact bracket preview of the current/upcoming round, relevant court/next match and recent advancing players; prioritize legibility over squeezing a full 32-player bracket into one narrow tile. Adjacent idle areas may use their available space without changing active courts' column positions; preserve identifiable court labels and return each column to its own match immediately when assigned/started. Any spare area across the display can show concise bracket progression only if it does not shrink or obscure active scores.
- **All courts active:** prioritize scores, clock, turn and local special animations; bracket snippets only if genuinely spare space allows. Never hide active games just to show the bracket. A paused, disputed, Farewell-pending or disconnected court with an active match is not idle; preserve the last confirmed score and appropriate state. A newly completed match holds its victory reveal before becoming eligible for bracket content. No fake timers or placeholder scores.
- Automatically switch from full bracket to ordered arena mode when the first match begins; keep championship focus and its winner reveal higher priority until the operator exits/final reveal finishes. Then return to the appropriate bracket/arena state. Allow an operator to preview the bracket or explicitly select a safe standby/bracket mode when no active games are obscured. Reconnect/refresh reconstructs the mode from authoritative current matches, not old animation state.
- Use the exact same confirmed, publication-authorized bracket projection as the website. Update as results and advancement are acknowledged; display a stale indicator when necessary. No manually maintained bracket or independent projector scoring state.

## 8. Mission Control / tournament administration

- From the project-deployment workspace select the correct session. Configure format, allowed number of entrants, 1–4 physical courts, stage settings and scoped staff. Validate session publication and age policy independently of the permanent project.
- Register entrants with a unique session entrant ID, display alias/consent, and minimal necessary private details if any. Do not require a Dusk Induskries account or collect unnecessary contact data from competitors. Confirm check-in, seeding, and withdrawals before generating the bracket.
- Single-elimination bracket with explicit byes, no duplicate participants, no cyclic match dependencies, no competitor simultaneously active on different courts. Generate bracket once, with deterministic progression and reviewed reseeding before start only.
- Assign a ready match and one active official to each configured court; forbid a second active match on the same court. A referee change is scoped to that court and withdraws the previous assignment. Referee remote follows the next match when assigned; prevent stale devices from continuing to score old matches.
- View all courts live, their last confirmed update time, waiting matches and completed results. Provide pause, adjudication/undo, manually verified results in paper fallback, advance/next match, result review and optional broadcast pause independent of scoring.
- Display mode controls: automatic arena / bracket mode, safe bracket preview, championship focus, or standby. Offer preview width testing before the public projector goes live. Keep controls off the projector itself.
- Keep match completion distinct from public result publication. Verify the final bracket and results; lock the tournament on organizer sign-off. Public display can publish provisional, authorized live results with appropriate state, then finalized results after review. Never auto-publish a restricted session due to its score or schedule.

### 8.1 Initialize tournament deployment (required, one guided flow)

Expose a prominent **New Tournament Deployment / Initialize** action from Master Control (the existing Mission Control workspace). Select the canonical convention/event edition and the permanent Donk Toss project, idempotently activate the existing project–edition link if needed, then create a distinct child tournament session or select an existing draft to initialize. Never create a duplicate event edition or project. The operator can repeat this flow for another tournament deployment under the same activation, at ANE or any other supported edition. Each newly initialized tournament is independent: its own names, court count, settings, assignments, bracket and visibility. Show all existing sessions with names/status so the operator knows which tournament is being initialized.

1. Enter a session name and configure its verified schedule/visibility, 1–4 physical courts, and approved stage-based rules (preliminary/final defaults); session defaults remain editable before play.
2. Enter public-safe player display names individually or paste a newline-separated roster. Give each player a unique session-scoped entrant ID; flag duplicate display names for disambiguation rather than merging competitors. Enforce configured participant capacity/check-in and applicable publication consent. No account creation or unnecessary contact information.
3. Generate a preview of a single-elimination bracket with random seeded draw by default, optional deliberate manual seeding, explicit byes and validation that every entrant occurs once. Persist the selected seeded draw on confirmation; do not silently re-randomize on retries or refresh.
4. Review the roster, court count, stage configuration and bracket, then confirm **Initialize Tournament**. Transactionally create/initialize only that draft session's entrants and bracket; use an idempotent request or equivalent protection against duplicate initialization. An already initialized session cannot be inadvertently regenerated; deliberate reset/reseed is only available before play and subject to explicit review. Never overwrite a second session or completed history.
5. Show the generated bracket, ready first-round matches and court assignment controls immediately. Suggested default: assign ready matches to available courts in numerical order through an explicit confirm/auto-assign action; do not auto-start matches or publish results. Operators can manage additional ready matches and scoped referee assignments from that same session workspace.

The initialization and session list flow belongs to R3; R4 presents its confirmed bracket and eligible spectator live coverage. Publication remains separate and private by default.

## 9. Backend, synchronization, privacy and recovery

Align with Phase 0 R1 foundations and prefer additive isolated changes. Minimal domain entities: session tournament settings/rules hash, entrants, courts, matches with current revision/projected state, ordered match actions and scoped official grants. A session may have different rules and independent time policy. Use foreign keys and database constraints for same-session ownership; enforce uniqueness in the database, not only the frontend.

- **Single write authority:** server validates authenticated actor, current assignment, match ID, expected revision, pinned rules and command payload. One transaction locks/rechecks authorization and match revision, appends the accepted action, commits current projection and bracket consequence together. Same request ID and identical payload returns prior receipt; altered reuse rejects. Two distinct commands against one revision cannot both be accepted. Return a safe snapshot with the server revision and acknowledgement ID.
- **Realtime:** use authoritative snapshot read + bounded polling during live matches as a reliable baseline; add Supabase Realtime as a safe session-scoped invalidation hint when isolation tests pass. Provide a session-scoped, publication-safe bracket and structured play-by-play projection from acknowledged transitions; the bracket, scores and activity feed must reconcile to the same confirmed revision. Publish sanitized event kinds/fields only, not the private action log. Refetch on reconnect, sequence gap, tab resume or revision mismatch. No raw private match action stream to public subscribers. Avoid fragile scoreboard-to-referee client relays or Make webhook queues.
- **Visibility:** public score projection only includes published parent entities, sessions, authorized broadcast state and allowed aliases/results. Respect session-specific audience policy across page, API, realtime channels and files; an 18+ content policy must be explicitly approved, not inferred from the title, and an age acknowledgement is not confidentiality. Private planning notes, referee identities/contact, bookings, internal disputes and raw action logs stay protected. Never include private fields in public or shared cached responses.
- **Roles:** owner/operator manages authorized tournament session(s); referee can score the active assigned court/match only; spectator reads an approved projection. Deny by default, server-side and database-enforced. No service credentials in a client. Revoked and reassigned refs lose write authority immediately at command validation, including stale cached grants.
- **Offline:** cache the remote shell where appropriate; retain the pending action ID, payload and base version locally and prominently label it unconfirmed. Do not describe this as offline multi-device synchronization. Stop accepting new electronic commands on an affected court if authoritative acknowledgement is lost; the operator may select manual mode. No speculative points should appear on the public display as confirmed.
- **Recovery:** snapshot reload restores existing match state; a dying phone is replaced by a newly assigned authenticated device; keep one official writer. For paper fallback, freeze the electronic scorer for that court, mark the display stale/paused, read back the last acknowledged revision and score, use numbered paper sheets with two-person confirmation, then reconcile server receipts against paper before supervised entry of missing actions. Re-enable electronic play explicitly after replay, standings and scores agree. No duplicate re-entry, no global database rewind.

## 10. Dynamic convention and project pages

The public website must automatically contribute an appropriate DTL module if the Furry Donk Toss project deployment is activated for the canonical convention edition **and is published/eligible for the viewer**. No manually created per-convention scoreboard pages.

- Before the session: published event details, rules, registration status if offered, and upcoming tournament schedule.
- During it: read-only current matches, court scores, live bracket and live play-by-play with live/stale state and safe alias display. Embeddable display updates from the same server projection used by the venue screen, not a duplicate score record.
- After it: approved full final bracket, winners, runner-up, and complete match-by-match tournament results. Optional recap can be published later. Permanent project workspace aggregates published deployment results across conventions; the convention edition workspace only shows that edition's linked sessions.
- For unactivated/unpublished/restricted-by-policy links, expose no ineligible module or hidden data. Never use dynamic page composition as a substitute for backend authorization.

### 10.1 Permanent Donk Toss history and bidirectional navigation (required)

- The Furry Donk Toss page under Special Projects is the permanent program home and tournament archive, not just a marketing or next-event page. List **each linked project deployment** by its canonical event/convention edition, grouping upcoming, live, and completed deployments. Public listings include only eligible published deployments; authorized project operators can view all deployments, including drafts, through Mission Control.
- Each deployment listing opens a detail view that identifies the convention/event edition and links back to its canonical deployment page. Show every eligible tournament session independently (including both ANE sessions), with its published status, tournament bracket and full results. A completed session's archive includes the complete bracket from earliest round through final, match opponents, final confirmed scores, win method (including special win or time), advancing player, champion and runner-up. Display byes, forfeits and corrections truthfully without inventing scores. Do not collapse independent sessions into one champion or bracket.
- From an event/convention edition's deployment page, the dynamically activated Donk Toss module includes a direct link to that edition's Donk Toss deployment and tournament archive plus a link to the permanent Donk Toss Special Projects page. From the Donk Toss archive, selecting a particular deployment returns to that same edition context. These routes are different views of the same canonical project-deployment relationship and sessions, not separately maintained archives.
- Upcoming and live sessions expose their corresponding published information; completed sessions retain their results as durable tournament history. Permit a public deep link directly to an eligible historical session's full results. Unpublish/restrict at the appropriate parent/session boundary and propagate to every navigation path; unauthorized internal records and private notes never become publicly visible. Do not require a viewer to use Mission Control or sign in to see eligible public results.
- Implementation: reuse one read-only published result projection, deriving the archive, deployment summary and bracket views from canonical session, match and entrant records. No manual re-entry of champions, parallel convention copies or result-copy tables. Historical results must not change when a new convention edition is enabled. Include an explicit archive navigation and historical-results acceptance test in R4.


### 10.2 Live tournament center and play-by-play (required)

Provide an original, sports-style mobile-first spectator experience reached from both the Special Projects archive and the edition deployment module. Each tournament deployment has its own live page and deep links to the selected match. Default view: current court scores, with easy access to bracket and play-by-play (e.g. Scores / Bracket / Play-by-play navigation; no copying a third party interface).

- Live bracket tracks all matchups, current round, byes, confirmed results, advances and upcoming matchups. Show unknown opponents as TBD. Update automatically without a manual refresh, preserving the user's viewport/selection.
- Play-by-play is a chronological, readable account of actual **acknowledged** tournament activity, not just a scoreboard and not an unfiltered action log. Include match start, player toss and its observed outcome (Miss, Feet, Snout, hex/style, Leaner or Knock-Out as applicable), round cancellation/net score, Immaculate/Farewell pending and resolution, Sitting, overtime, win, advancement, and public-safe corrections. Each entry has the relevant public player alias, court, match/round and time or stable sequence. A first-throw value is explicitly provisional until round resolution; never represent provisional points as running match points.
- Filter to all courts within the selected session or to an individual court/match. Show a meaningful recent activity window, load older entries as needed, and allow following new plays without forcibly jumping while a spectator scrolls historical plays. No invented commentary or event ordering: derive concise natural-language labels from typed, accepted domain transitions and tie them to stable event IDs and authoritative sequence/version, with deterministic cross-court ordering. Repeated deliveries and refresh/reconnect never duplicate plays; corrections supersede or explicitly correct earlier public events and reconcile all affected results without exposing internal adjudication notes.
- Retain a live/stale/complete status, preserve the last confirmed snapshot offline, and indicate when backfilling after reconnect. Respect publication/visibility, session isolation and aliases throughout the public projection, links, caches and subscriptions; a restricted/unpublished session cannot leak through a feed. Keep raw private actions, auth identifiers and notes protected. Post-event, retain full eligible bracket/results and an optional historical play-by-play view from the same data.
- Keep the feed independent of animation durations and the ref flow. R3 supplies the authoritative bracket/action history and safe structured projection; R4 implements the adaptive arena and public tournament center. Do not add a second scoring log or public write path.

## 11. Verification matrix

Tests must use synthetic fixtures or isolated databases with outbound publishing/provider calls disabled. Separate reducer unit tests from real integration and device/browser rehearsal. “Pass” means actual behavior tested; fixture-only contract tests must be labeled as such. Persist a human-readable test report in the repository with the PR.

### 11.1 Minimum deterministic scoring vectors

Notation: A/B are current players; `F=2` feet, `N=3` snout, `M=0` miss, `H` hex, `S` style, `I` Immaculate, `D` Sitting. Assume A is the round opener unless specified. These are expected outcomes for the owner-approved scoring baseline, including the December 17 clarifications. Operational clock settings and any additional physical-modifier edge cases are subject to rehearsal validation in section 13.

| ID | Starting score A:B / input | Expected outcome |
|---|---|---|
| S01 | 0:0; A F, B N | 0:1; B opens next round |
| S02 | 4:2; A F, B F | 4:2; A still opens |
| S03 | 0:0; A M, B M | 0:0; same opener |
| S04 | 0:0; A F+H+S, B N | A value 5, B 3; 2:0 |
| S05 | 0:0; A N+H+S, B F | A value 7, B 2; 5:0; no duplicate award |
| S06 | Miss with style/hex input | Reject invalid modifiers or normalize per validated contract; never award point |
| S07 | 9:8; A F, B M | 11:8; A wins by target/margin |
| S08 | 9:10; A F, B M | 11:10; match continues because margin is one |
| S09 | 10:10; A N, B M | 13:10; A wins |
| S10 | 5:0; A F, B M | 7:0; A skunk win |
| S11 | 5:0; A N, B M | 8:0; A wins by skunk (threshold crossing) |
| S12 | 13:12; final rules; A F, B M | 15:12; A wins |
| S13 | 6:4; A I | Farewell pending; B responder; mat remains occupied; score stays 6:4 |
| S14 | S13; B I | Successful defense; no points added, resume at 6:4; A opens next round |
| S15 | S13; B valid Leaner | Successful defense; no points added or stolen, resume at 6:4; A opens next round |
| S16 | S13; B ordinary non-Leaner or M | A wins by Immaculate; no further toss |
| S17 | 6:4; A F, B I | Farewell pending; clear mat; A gets an additional response; no provisional point award |
| S18 | S17; A I | Successful defense; restore 6:4; A (original round opener, not Immaculate player B) opens next round |
| S19 | S17; A M / non-Immaculate ordinary landing | B wins by Immaculate |
| S20 | S17; attempt Leaner or Knock-Out | Reject as illegal action for that state; no accepted action/score change |
| S21 | 0:6; A D | A wins immediately irrespective of score; no Farewell |
| S22 | S13; B D | B wins immediately; no additional response |
| S23 | S17; A D | A wins immediately; no additional response |
| S24 | 5:3; expiry between completed rounds | A wins on time; no new regulation round |
| S25 | 4:4; expiry after first ordinary toss; complete round yielding A +2 | 6:4; A wins after round completion |
| S26 | 4:4; expiry after a completed tied round, next overtime A N / B F | 5:4; A wins overtime without requiring lead of two |
| S27 | Overtime A F / B F | Remain in overtime, tied score; preserve opener |
| S28 | Expiry during Farewell, respondent successfully defends, restored score 6:4 | Resolve at completed round boundary; A wins on time |
| S29 | 1:1; A N, B F with valid Leaner | Adjusted A 0, B 5; 1:6; B opens next round |
| S30 | 1:1; A N; B successful Knock-Out; both finish F | Adjusted A 2, B 2; remain 1:1; A opens next round |
| S31 | Undo first or second ordinary throw / Farewell observation | Prior valid state, score, responder and turn reconstructed from compensating action; no silent deletion |
| S32 | Retransmit accepted action with same ID and payload | Identical prior receipt/state; no duplicate point or advancement |
| S33 | 2:1; A N+H+S, B F with valid Leaner | A ordinary 7, B ordinary 2; adjusted A 0, B 9; 2:10; B opens next round |
| S34 | 2:1; A N+H+S, B F+H+S with valid Leaner | Independently valued 7 and 5; adjusted A 0, B 12; 2:13; B wins by target/margin; no repeated modifier application |
| S35 | 1:2; B opens with F, A N with valid Leaner | Adjusted B 0, A 5; 6:2; A opens next round; B's two previously earned points stay intact |
| S36 | 2:1; A N, B successful Knock-Out finishes F; A's Donk ends non-scoring | Adjusted A 0, B 2; 2:3; B opens next round |
| S37 | 1:1; A N+H+S; B Knock-Out attempt ends M, A displaced | Preserve A original 7; B 0; 8:1; A opens next round |
| S38 | 2:1; A N+H, B successful Knock-Out ends N; A finishes F outside hex | Recompute A 2, B 3; 2:2; B opens next round |
| S39 | 1:1; B opens with N; A successful Knock-Out; both finish F | Adjusted A 2, B 2; remain 1:1; B opens next round |
| S40 | 4:4 overtime; B opens with I; A valid Immaculate defense | Remain in overtime, no points added; B remains opener |
| S41 | 0:5; A M, B N | 0:8; B wins by skunk (threshold crossing) |
| S42 | 0:0; A N+H+S, B F with valid Leaner | Adjusted A 0, B 9; 0:9; B wins by skunk |

### 11.2 Integration and authorization acceptance

1. Real isolated database: two independent session chains share one project deployment and canonical edition but never a match, action, bracket seed or effective referee grant. The same request ID can exist in different matches without collision; a retry of one match action remains idempotent.
2. Four simultaneous court matches: legitimate referees can control only assigned matches; wrong session/court, anon user, spectator, revoked ref and stale assignment commands fail without side effects. Unauthorized readers get no protected session metadata. Reassign during a match and confirm the previous official cannot continue.
3. Race two distinct commands against the same match revision. Exactly one is accepted; invalid payload reuse, bad version, duplicate click and inconsistent parent FKs never alter score twice. Verify a server transaction's event log plus score and bracket state agree. Test withdrawal/byes and prevention of competitor/court overlap.
4. Complete two synthetic tournaments end-to-end, including ordinary wins, skunks, both Immaculate sequences, successful/failed Farewells, Sitting, timed wins, ties/overtime, reassignments, undo, bracket advancement and result lock. Replay all accepted actions; compare winners, scores and bracket with the final server snapshot.
5. Test absent/unpublished project deployment, project publication, session visibility, audience eligibility, stale subscription and cache-key isolation separately on public page, display and APIs. A public display never leaks private roster/notes or unpublished 18+ data.
6. Seed Donk Toss deployments for two distinct convention editions and two completed sessions for one edition. From the permanent project page open each deployment and all eligible full brackets/results; from each canonical edition deployment page open the matching Donk Toss details; verify return links, session-specific deep links, chronological history, scores/win methods, winners/runner-up, byes and forfeits. Confirm both navigation paths read the same records, a new edition does not alter history, and restricted or unpublished results cannot leak through either path, linked routes, or caches.

7. Initialize one tournament at a standalone supported event edition and at least three tournament deployments under another existing edition/project link. Enter/paste distinct rosters, confirm generated brackets (including non-power-of-two entrants and explicit byes), retry initializations and confirm no duplicate records, no auto-publication and no cross-tournament entrant/match/action/assignment contamination. Reopening a completed tournament must not regenerate its bracket or change its history.
8. Verify live bracket, scores and sanitized play-by-play for multiple live courts and two independent sessions; compare acknowledged revisions, sequence ordering, correction handling, reconnect/backfill, stale state, and duplicate delivery. Pending provisional throw values cannot become confirmed running points. Unauthorized sessions/notes/identities cannot leak via any public view, feed, cache or subscription.

### 11.3 UI and broadcast acceptance

- Exercise 1, 2, 3 and 4 configured court layouts at projector-like 16:9 dimensions (at least test 1280×720 and 1920×1080), plus actual venue screen and phone viewport. Courts appear strictly 1 through N from left to right in audience orientation. No unreadable clipping or overlap; adapt player sublayout before shrinking essential text.
- Mark Court 2 finished, idle or disconnected while Courts 1, 3 and 4 remain active; its column is retained. Verify winner reveal then bracket preview or upcoming match, while disconnected active games keep their stale confirmed scores. Ensure every other court's position, clock and score remain unchanged.
- Verify full live bracket before the first match, across all-idle between-round intervals, and after the final victory reveal; automatically restore ordered arena tiles when play starts. Exercise 1–4 configured courts, 16/32-player brackets, concurrent court transitions and refresh/reconnect; bracket labels remain legible and active matches/animations are never obscured. Test the mobile public scores/bracket/play-by-play views and cross-navigation for each independent tournament deployment.
- Verify the guided Master Control initialization flow with name entry/paste, bracket preview, explicit confirmation, separate sessions, safe re-entry, court assignment and no automatic match start or public publication.
- Trigger simultaneous score, Immaculate/Farewell and Sitting/win events on different courts. Each court animates locally, other boards stay readable, and the server accepts ongoing scoring independently. A Farewell persists as a state after the initial animation, not merely an animation timer; early response cannot leave a stale Farewell overlay.
- Trigger/exit Championship Mode under authorized conditions. Never expose unrelated live-court data or obscure active matches without operator review. Refresh and reconnect during each mode and special state.
- The remote on actual iOS and Android devices handles single-tap miss, response restrictions, modifier toggles, correction, accidental duplicate taps, terminal confirmation, low connectivity and reassignments. Test VoiceOver/TalkBack or accessible labels and reduced-motion preference; avoid strobe. Verify optional audio disabled cannot block scoring.
- Simulate connection loss mid-throw and mid-Farewell, network retry, dead device and stale projector snapshots. Demonstrate paper fallback, preserve the last server acknowledgement, reconcile before resuming, and verify no double score or bracket advancement. Rehearse actual operation with non-developer referees.

## 12. Codex work packages and release gate

### R2 — rules and reducer only

Read the R1 domain contracts and this PRD. Implement a pure versioned reducer, typed observation/action interface, explicit turn/special progression, timing rules, replay and tests. No production SQL or provider actions. Translate every applicable vector into pass/fail tests, including the owner-approved additive Leaner, full modifier theft, both-position Knock-Out revaluation, skunk threshold crossing, and original-opener Farewell restoration. Do not invent scoring values. Attach approved rule version/hash to a session before a match can begin. Validate remaining operational/physical checks in section 13 before live release.

### R3 — tournament operations

Reuse R1 canonical project/session relationships and protected authorization framework. Build independently initialized tournament deployments, player roster entry/preview/confirmed idempotent bracket generation, minimal tournament relations, transaction, duplicate prevention, bracket and assignments, scoped Mission Control operations, publication-safe structured bracket/play-by-play projections, and real isolated integration coverage. Refactor shared domain logic rather than creating release-numbered component/API families. No destructive change, production data reset, or external publishing integration change. Review schema, constraints, policies and tests separately.

### R4 — referee and broadcast

Build the mobile remote, full-width projector experience, adaptive court layout with full/idle-space live bracket, scoped animation state, championship mode, public tournament center with live scores/bracket/play-by-play, and historical results module using the confirmed server snapshot. Use one shared rules engine and no client-specific calculations of authoritative outcomes. Rehearse network and display failover. Provide a clear preview mode with synthetic competitors and no production effects. No live publication or release without operator review.

**ANE go/no-go:** owner signs off the actual rules/edge cases, session details, age/publication policy, court count, referee assignments, capacity and fallback lead. Run two complete rehearsed tournaments, restore/replay and compare results; test actual projector, phone controls and connections. Require zero unresolved score discrepancies, duplicate accepted effects, unauthorized mutations or cross-session access. Freeze nonessential changes before the event. If electronic gates fail, operate the tournament manually without public fake-live scoring. More decorative animation is never a substitute for reliability.

## 13. Scoring decisions approved; remaining rehearsal checks

### 13.1 Owner-approved rulings (December 17, 2026)

The following five decisions were explicitly confirmed by the product owner. They are implementation requirements, not proposed defaults or blockers.

| ID | Approved ruling |
|---|---|
| Q1a | Ordinary Leaner adds the opponent's entire throw value to the attacking Donk's own value; the opponent's adjusted round value is zero. |
| Q1b | All earned hex and style bonuses are included in the stolen value. Independently evaluate each Donk before transfer. Never deduct previously earned running points. |
| Q2 | Successful ordinary Knock-Out re-scores both Donks from their final resting positions; normal cancellation follows. Failed attack preserves the first Donk's original value. |
| Q3 | Skunk uses at least 7 with opponent zero (or the configured threshold), including a jump from 5–0 to 8–0. |
| Q4 | Successful Farewell restores the prior confirmed score, awards no points, and preserves the original round opener when play continues. |

### 13.2 Remaining rehearsal and venue checks

| ID | Item | Current decision / validation |
|---|---|---|
| V1 | Knock-Out modifiers and unusual physical interactions | Implementation assumption: evaluate middle hex at each Donk's final scoring position after a successful Knock-Out; style remains attached to its originally adjudicated throw if that Donk still scores. Failed attack preserves the first value including original modifiers. Confirm the physical adjudication convention in rehearsal; do not infer new style or special wins from the displacement itself. |
| V2 | Clock, safety and overtime | Official pauses are logged, no automatic pause for effects; finish required round/Farewell, higher score wins on expiry, tied score enters cancellation overtime. Validate in practice. |
| V3 | Session and grand-final policy | Confirm verified schedule, audience settings, timed/untimed final selection, capacity and exact published display-name consent. Do not hardcode these in R2. |

These operational and physical checks do not reopen the five approved decisions, block R2 implementation of the approved deterministic rules, or halt unrelated R&D. If an exceptional physical interaction cannot be safely adjudicated with the digital tool, preserve the last acknowledged state and use referee/supervisor review rather than guessing. Rehearse the full scoring set before public release.

## References (for Codex)

- Phase 0 Revision 2, current architectural direction: https://github.com/duskdawolf/Dusk-Dashboard/blob/16bf1a1/docs/architecture/PHASE-0.md
- R0 contract PR: https://github.com/duskdawolf/Dusk-Dashboard/pull/1
- Original Donk Toss trial rulebook (relevant revised rules are fully specified in this document; no private source file or access link is required for implementation).
- User-approved December 17, 2026 refinements: 4–6 minute matches, 11-point target, 15-point final, 7–0 skunk, five-minute clock, context-sensitive ref controls, Sitting during Farewell, animated broadcast states, horizontally ordered 1–4 courts with fixed idle slots, fullscreen final, permanent tournament archive with full results and cross-navigation between project and convention/event deployment pages; approved additive Leaner theft of complete modified throw value, successful Knock-Out rescoring of both final positions, threshold-crossing skunks, and original-opener restoration following successful Farewells.

**Principle:** one source of truth for a match, many views of that truth. Let the engine manage the rules, the officials manage the play, and the scoreboard manage the spectacle.
