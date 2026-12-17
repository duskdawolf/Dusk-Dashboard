# Dusk Induskries · Phase 0 architecture review

**Public edition · 17 December 2026 · Alpha v31.2**

This redacted edition preserves the architectural decisions, diagrams, functional requirements and implementation plan. It omits live account information, production inventories, private planning details, run histories, and specific security findings. **CURRENT** describes the audited code. **PLANNED** identifies proposals requiring review. This is a design reference and does not authorize deployment or removal of any feature.

## Decision brief

**Retain one Next.js application and one Supabase publishing queue.** Adopt the Convention Directory as the source of official facts, with a single participation record per edition. Build the minimum tournament workflow independently of broader task and public-site changes.

Use ANE 2027 as the planning example. The proposed tournament path needs one permanent project, one edition relationship, and two independent sessions. A planning example does not announce an appearance or confirm a schedule.

Start with an isolated authorization regression suite. In parallel, obtain approved event facts and versioned game rules. Verify scoring and recovery before releasing referee controls. Preserve historical URLs and provider receipts throughout the transition.

## A · Current architecture and evidence

### Scope and evidence

The [audited revision](https://github.com/duskdawolf/Dusk-Dashboard/tree/438e7b6ec4d1476d1002e6bdf8ba97caed0af175) is the reference for this report. The review covered source, SQL, documentation, tests, public pages, and available infrastructure through read-only inspection. Installed adapters alone do not establish account authorization or successful delivery. The review did not send a live post or exercise authenticated production writes.

See the [knowledge base](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/docs/README.md), [architecture](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/docs/architecture.md), [data model](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/docs/data-model.md) and [setup instructions](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/docs/setup.md).

### Runtime and active paths

One Next.js App Router application already implements the modular-monolith direction. React server pages plus stateful client managers call same-origin handlers. Domain logic is split across route code, generation-numbered helpers, provider modules and SQL. The source tree defines no standalone worker. Keep Node 24, Next 16.3.8, React 19.3, TypeScript 7.0.2, Tailwind 3, Zod, Luxon, Supabase JS 2.117.2 and SSR 0.12.7, OpenAI SDK 7.28, Sharp, Web Push and map tooling. Versions come from [the lockfile](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/package-lock.json). Many manifest ranges say latest. Stripe is installed, with no verified checkout or webhook. No verified Shippo, QuickBooks, or ClickUp sync follows from the ID fields.

| Surface | Current implementation |
|---|---|
| Public Affairs | [Home](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/app/page.tsx) → [repository](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/lib/repository.ts) filters published events, attaches edition and featured image projections. Map, event cards, links, Donk hero. [Archive](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/lib/deployment-archive.ts) and [report](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/lib/incident-report.ts) produce future/past and slug pages. |
| Mission Control | [Dashboard layout](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/app/dashboard/layout.tsx) → navigation, account, settings, notifications, brand/media, Posts, directory and Events. [UnifiedEventsPage](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/components/alpha92/UnifiedEventsPage.tsx) consumes Alpha92 events, joins preps, cases and media. |
| Deployment Operations | [Con-prep layout](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/app/dashboard/con-prep/layout.tsx) always renders [Alpha8ConventionWorkspace](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/components/alpha8/Alpha8ConventionWorkspace.tsx) and ignores children. Summary reads prep, event, planning rows and totals. Alpha8 records handles direct edits, Alpha9 sub-events handles appearances, Alpha7 handles analysis, Alpha91 media and Alpha92 events handle reuse. |
| Directory | [Admin review](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/app/api/admin/convention-directory/route.ts) requires admin. [Operator search](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/app/api/convention-directory/route.ts) queries the official view. [Server](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/lib/convention-directory/server.ts) validates and copies official facts on activation, checks aliases and conflicts. [Source transport](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/lib/convention-directory/fetch-source.ts) restricts network destinations. |
| Special Projects | [Donk Toss](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/app/donk-toss/page.tsx) and DonkHero are static presentation. Projects table exists with slug, summary, status, content and publication. |
| Social and AI | [PostManager](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/components/PostManager.tsx), SocialProviderPanel, SocialReviewModal, global Chaos chat and Alpha8 Chaos card. Privileged routes call OpenAI, Postgres and provider adapters. |
| Other public features | Shop/product reads, sticker factory and [quote POST](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/app/api/quotes/route.ts) with Zod and mock response if server unconfigured. Manifest and [service worker](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/public/sw.js) support install/push events. |

### Current data flow

```mermaid
flowchart LR
    Catalog[Legacy catalog] -->|backfill| Directory[Series and editions]
    Directory -->|reference and copied facts| Event[Event]
    Event --> Prep[Private prep]
    Prep --> Children[Tasks, packing, costs and sessions]
    Event --> Public[Public deployment report]
    Directory -->|official view| Public
    Cron[Supabase Cron] --> Tick[Next automation tick]
    Tick -->|sweep| Prep
    Tick -->|reminders| Children
    Tick -->|optional refresh| Directory
    Tick --> Jobs[Platform jobs]
    Jobs --> Providers[Provider adapters]
```

### Automation responsibilities

| Workflow | Source and trigger | Direction |
|---|---|---|
| Consolidated scheduling | Supabase Cron invokes the application's automation tick. | Keep a single scheduler. Monitor child outcomes and avoid paid polling. |
| Lifecycle and readiness | Database functions respond to planning changes and elapsed time. | Compute shared indicators once and require authorized closeout. |
| Directory | Review, official-source refresh and discovery use the same catalog. | Keep source validation, leases and backoff. Quarantine conflicts. |
| Reminders | Session times, user preferences and per-channel deliveries. | Deduplicate by occurrence and expire obsolete reminders. |
| Social publishing | Platform jobs become due independently. | Preserve receipts, controlled retries and provider-specific reconciliation. |
| Calendar and external tools | Application contracts exchange provider identifiers and receipts. | Verify consumers before retiring any integration. |
| Copilot and image generation | Operator requests generate suggested changes or media. | Require human review and limit context to the task. |

### Social Dispatch and Chaos preservation baseline

The composer manages master text, ordered media and per-platform schedules. Social Review proposes copy, media order and timing. Global chat and deployment analysis use typed proposals. Unify the review experience while keeping explicit approvals for consequential actions. See [Chaos Copilot](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/docs/features/chaos-copilot.md) and [social publishing](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/docs/features/social-automation.md).

| Provider | Support in audited code |
|---|---|
| [Telegram](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/lib/social/telegram.ts) | Direct bot text, images, video and albums. |
| [X / twitter](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/lib/social/x.ts) | OAuth, text and media. |
| [Instagram](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/lib/social/instagram.ts) | OAuth and media containers, feed, Reels and carousel paths. |
| [Bluesky](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/lib/social/bluesky.ts) | Credential-based text and image publishing. |
| Snapchat | Staged selection, no live adapter or automated review enum. |

## B · Ownership, duplication and conflict register

Official facts, operational decisions and historical evidence have different owners. Where the same information appears in multiple records, resolve the difference by provenance and preserve the original until the migration is verified.

| Current sources | Canonical owner and migration rule |
|---|---|
| convention_catalog, bundled snapshot, convention_series, official_sources | Series owns slug, durable name, website, branding. Catalog stays read-only provenance after cutover. Map by existing IDs and reviewed aliases. Never merge by year. |
| convention_editions, aliases, sources, hotels, runs, candidates, legacy_links | Edition owns dates/precision, timezone, location, venue, theme, registration, schedule and verified sources. Retain opaque occurrence key. Review changes against protected manual values before apply. |
| events, con_preps | Event remains universal deployment identity and URL. Prep owns private logistics, readiness and lifecycle. Explicitly assign shared records. New convention activation creates or restores one pair transactionally. |
| Copied event facts | Verify local dates, titles and participation windows. Treat intentional copy as editorial headline or attendance window only after review. Verify the effect on completion before changing end dates. |
| projects, static Donk, deployment_sub_events | Project owns rules and branding. New project_deployments owns edition context. Reuse session ID for reviewed history in its original context. Create two new ANE sessions only with approved times or permit unscheduled drafts. |
| prep_tasks, packing_items and both template families | One task row per operation. Preserve source, order, parents, flags, calendar IDs and quantity. Translate templates on instantiation first. |
| travel_segments, hotel_stays, con_registrations, cost_entries | Private bookings own confirmations and estimates. Ledger alone drives totals by currency and budget readiness. Link via unique external key after review, never sum both representations. |
| Work blocks, overrides, preferences, tasks, sessions | Tasks own preparation time. Sessions own appearances and tournament slots. Combine read models and preserve external IDs. |
| events, find_me_notes, generated assets, user branding | Keep one appearance projection, separate consent for public and poster. Event owns approved editorial content. Generated outputs remain versioned artifacts. Derive next eligible stop, include session/brand inputs in stale detection. |
| media.event_id, event_media, post_media, edition branding | Media owns files and alt text. Each link owns order, featured or caption override. Backfill only missing verified links and retain brand assets privately. |
| case_studies, event description, archive | Preserve independent history. Review explicit matches before linking. Case owns narrative and publication. Derive facts from deployment. |
| posts, post_platforms, metrics, provider connections | Parent owns intent, child owns approval version, payload, schedule, receipt and state. Use only published child snapshots in public modules. Metrics remain time-series per provider. |
| Copilot tables, profiles, preferences, grants, notifications | Profile plus explicit scoped assignment owns access. Action owns decision and outcome. Delivery owns channel receipt. Preserve all identifiers and separate AI context from raw records. |

## C · Target architecture

**PLANNED • minimal extension of the current stack.** Retain one Next application, one Supabase database, Auth and Storage, one scheduler and one provider dispatcher. Domain boundaries are typed server functions beside the existing helpers. Move one caller at a time. A workspace is an authorized query and a layout. No workspace table, separate identity service, general workflow engine, page builder or second queue.

### Relationships

```mermaid
erDiagram
    SERIES ||--o{ EDITION : has
    EDITION o|--o| EVENT : identifies
    EVENT ||--o| PREP : extends
    PROJECT ||--o{ PROJECT_DEPLOYMENT : activates
    EDITION ||--o{ PROJECT_DEPLOYMENT : hosts
    PREP ||--o{ SESSION : schedules
    PROJECT_DEPLOYMENT o|--o{ SESSION : groups
    SESSION ||--o{ COURT : allocates
    SESSION ||--o{ ENTRANT : registers
    SESSION ||--o{ MATCH : contains
    MATCH ||--o{ MATCH_ACTION : records
    COURT o|--o{ MATCH : stages
```

```text
Convention series 1 ── * Edition 1 ── 0..1 Event 1 ── 0..1 Prep
                          │                  │                │
                          │                  ├─ Media links   ├─ Private bookings
                          │                  ├─ Case (0..1)   ├─ Ledger / tasks
                          │                  └─ Posts         └─ Sessions
                          │                                        │
Project 1 ── * Project deployment * ── 1 Edition                    │
                      └────────────── 0..* linked sessions ────────┘

One session → zero or one tournament configuration
           → entrants, courts and matches scoped by session
Match → ordered scoring actions including reversals
Court → assigned referee via a scoped staff grant

Post 1 ── * Ordered media links * ── 1 Media
Post 1 ── * Platform job 1 ── * Metric samples
Action → authorized target → human decision → typed operation → audit
```

Edition references above denote the same row. Non-convention events remain valid without an edition. Session links are optional for ordinary appearances. A permanent project is valid with zero links.

### Smallest viable schema, in order

1. **Repair before adding.** Keep existing series slug and unique (series_id, edition_key). Keep the directory verification guard and legacy exemptions. Add uniqueness on non-null events.convention_edition_id after checking duplicates under a write fence. Preserve con_preps.event_id uniqueness. Add nullable archived_at to events for reversible deactivation, with explicit closeout on prep. Keep publication independent. Exclude archived deployments from upcoming and automated transitions, retain intentionally published history. No enabled mirror. Past event-only records may acquire a prep on activation. Validate concurrent creation of draft retrospectives. Preserve existing standalone null links.
2. **One new relationship for projects.** Reuse projects.id and its unique slug. Add project_deployments(id, project_id FK, edition_id FK, state, visibility, objectives, config) with non-null parents, unique pair and restricted parent deletion. Validate state and versioned configuration. Keep reusable rules in project content or code with a versioned approved snapshot pinned to each tournament. No generic configuration language. Require a matching active deployment before an edition project can go live. Keep project publication independent for standalone use. Existing published booleans suffice for the private/public MVP. Add constrained visibility for unlisted when needed, with a single effective source per row during transition.
3. **Reuse deployment_sub_events.** Add nullable project_deployment_id FK, submission state, audience restriction and publication, default private. Use the existing title, starts_at, ends_at, room, attendance, suiting and reminders. Current starts_at is mandatory. Until exact times are approved, keep plans on the project deployment or relax only for explicitly unscheduled private drafts with null-safe readers. No invented times. Validate end after start. Require session → prep → event → edition to equal project deployment edition. Enforce by DB constraint trigger on links and parent reassignments, lock related rows and prevent relinking active history. First verify redundant session.event_id, retain under consistency protection for old clients and eventually derive it. Two sessions share one project deployment, never a match stream.
4. **Permissions and audit only where needed.** Add one scoped assignment relation with profile FK, role, validity/revocation, typed FK to exactly one supported parent (initially project deployment or court), and unique active grants. Referee grant binds a court and its current match. No global role elevation. Extend to event/project staff when operationally needed. Add append-only administrative audit records for sensitive permission, override, publication and lifecycle operations because Copilot and scoring logs do not cover them. Restrict deletion of referenced history. Use existing logs for their own domains.
5. **Tournament minimum.** Put typed tournament format, state and immutable rules version/hash on the session for one tournament per session. Add entrants for registration/seed/display consent, courts for station assignment, matches for bracket slots, source winners, round, court, version and current state, and match_actions for ordered inputs and corrections. Each is relational because many records exist per parent. Composite keys enforce same-session competitors, bracket predecessors and courts. Enforce distinct participants, one active match per court, no concurrent assignment of a competitor, unique match/sequence and match/request ID. Validate bracket acyclicity and format. Derive bracket and winners from matches. No separate score, result, remote, lifetime-stats or bracket-copy tables.
6. **Later, widen existing tasks.** Make prep FK nullable only with a checked context rule. Exactly one of prep, project or project deployment, or an explicitly authorized general context with no such FK. Add a session FK only when needed. Require same-context parent, reject self/cycles transactionally including concurrent moves. Use existing task_type, status, required, counts_toward_readiness, sort, due, parent, notes and source. Add optional packing quantity/category and constrained type-specific validation. Preserve unknown legacy types. Reuse status for packed, derive packed from done. Add completion timestamp, priority or assignee only as used. No separate packing state. Extend cost_entries similarly for project-only spend and derive deployment totals from one ledger.
7. **Later, contextual links.** Keep posts.event_id for event-only context. Add explicit project or project-deployment FKs for single scope, derive parent contexts. If a real campaign spans multiple independent entities, use typed junctions with unique pairs. Apply the same approach to media, case studies and Copilot context only when needed. Preserve provider job IDs. Add approved snapshot/hash, approved actor/time, original schedule, lease, retry due time and reconciliation state on existing jobs. Use an attempt ledger only if receipt history cannot be retained otherwise.

**Field ownership cutover.** Event slug, Dusk headline, description, participation settings, public copy and poster pointers stay on events. Permit custom titles independently of official names. [Current activation](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/lib/convention-directory/server.ts) copies facts, while existing required title, start_at and quarter constrain an immediate switch. Start with a shared resolver for all consumers, official edition first and marked legacy fallback pending review. Do not overwrite legacy timestamps. Move calendar, archive, readiness inputs, social links, map and poster reads together by verified edition. Once consumers are migrated allow copied columns to be absent for linked conventions, retain required native event fields for other types and derive quarter locally. Enforce through checked DB writes after cutover. Store an intentional participation window only for genuine differences. Use local dates and IANA zones for date-only values, with end exclusive at next local midnight. UTC instants for timed sessions. Keep legacy aliases for imported opaque keys. Use a stable public occurrence slug unique per series only if existing keys are unsuitable for URLs. A year can be a reviewed alias, never the identity.

### Workspaces and public composition

| Entry | Shared server result | Contextual tools |
|---|---|---|
| `/conventions/{series}/{occurrence}` | Resolve edition and its one deployment. Join activated projects and ordered sessions. | Operations tab shows prep, readiness, owned and linked tasks, bookings, ledger, schedule, media, posts and recap for permitted staff. |
| `/projects/{slug}` | Permanent project, all permitted deployment links, standalone content. | Rules, SOPs, equipment, project tasks, budget, branding, history and approved extensions. |
| `/conventions/{series}/{occurrence}/projects/{slug}` | Unique project-deployment lookup from either parent. | Submissions, age policy, staffing, packing, sessions, event tools, results and retrospective. |

Keep /dashboard as Mission Control with global entry lists and existing deep links. Start by linking to Alpha8, Posts and media with validated context parameters. Existing /deployments/{slug}, /chaos/{slug}, /donk-toss and standalone case URLs must continue to resolve. Use one canonical link and tested redirects after parity. Do not silently rename anthro-new-england to ane.

**Public read boundary.** Return only approved fields from server projections with database-level grants/views, verify all ancestors, filter child publication again, keep private responses uncached and separate from shared public cache keys. Unlisted allows direct access, excludes search, feeds, sitemap and parent lists, and offers no confidentiality. For restricted content check audience authorization on page, APIs, files, previews and realtime subscriptions. Age acknowledgement alone cannot protect confidential material. No unpublished staff, bookings, confirmations, tasks, financial data or provider state in props, metadata or AI copy inputs.

**Code registry.** Each module declares supported context, capability, lifecycle, required safe fields and renderer. It receives prefiltered data. The page orders an edition-specific hero, limited approved design tokens, appearances, project features, live results, dispatches, gallery and narrative. Prefer featured deployment image → edition banner → edition logo → series logo → placeholder. Before the event use countdown and planned appearances. During it show the next session, current scoreboard and dispatches. After it show frozen results, gallery and recap even while internal closeout is pending. For a private Donk deployment render nothing public. For an eligible one show rules and only published sessions, then live court modules only during an authorized broadcast. Permanent project modules aggregate permitted appearances and decided results across editions. Other conventions get none. No stored executable markup.

**Next Stop** is currently an operator-selected poster flow, not just a next-date query. Preserve reusable backgrounds, selected brand references, copy, validation, corrective render, downloads and history. Derive a public next stop from active, published, non-cancelled upcoming participation ordered by effective start and stable tie-break. Show a current event separately. Preserve manual poster route order privately. Hash exactly the approved route, appearance text, assets and generator version. Never regenerate as a side effect of a read.

### Task scoring proposal for review

One master list with owner labels, hierarchy, fast mobile entry, and filters for packing, upcoming, overdue, high priority, incomplete and complete. Both views mutate the same versioned row and invalidate all related summaries. Aggregate direct deployment tasks plus linked active project-deployment tasks by unique task ID. Permanent project work stays separate unless explicitly allocated. Show project readiness as a filtered calculation, never as an additional parent score.

**Why a flat 65/35 split is risky.** With 100 packed leaves, one undone registration and fully budgeted costs, a flat formula would display 99% despite missing registration. This hypothetical illustrates why critical gates should stay visible.

**Recommended initial rule** — one task system, 65 operational points and 35 ledger points. Inside the operational term retain the observed 55:10 non-packing to packing balance until calibrated. Do not add a second packing bonus. Score eligible leaves only. Group eligible leaves by top-level objective within each type, average leaf completion inside each group then mean the groups. Splitting one kit into 30 items cannot outweigh another complete kit just by row count. Top-level standalone leaves each form a group. Show unresolved critical gates such as registration separately and block a “ready” label regardless of percent. No discretionary priority multipliers initially.

- Include required, eligible leaves. Exclude optional or waived leaves. Count done only, record a waiver reason for skipped required work. Preserve historical skipped treatment in the old comparison until reviewed. Evaluate structural leaf status before eligibility, so excluded children do not resurrect parents. Containers show progress but never score. Quantity tracks the requirement, and only a completed packing leaf earns its point.
- Let T, P and B be proportions. B stays budgeted-or-paid ledger row share, not cash coverage. Display currency totals, unbudgeted costs and payment gaps alongside. For applicable T and P, O = (55T + 10P) / 65. If one type is explicitly inapplicable, the other supplies O. Overall = round(100 × (65O + 35B) / 100). Drop explicitly inapplicable top-level components and renormalize remaining weights. Round once.
- Empty expected work is “unassessed” with denominator retained and zero contribution, never a green completion. If nothing can be assessed, show N/A. Explicit exemption requires an authorized decision. Examples with all applicable: T=0, P=1, B=1 gives 45%. T=0.5, P=1, B=1 gives 73%. With packing explicitly exempt and the same T and B, 68%. No budget rows without exemption cap the displayed provisional score at 65%.
- Run shadow comparisons on synthetic and staging data, including unusually deep trees, optional-only parents, cross-context moves, project deactivation, zero-cost cases and reversals. Review deltas by owner before switching. Derive a single summary or recompute it via one database function. Distinguish planning, packing and traveling cues from explicit closeout. At end date prompt for outstanding equipment, spend, reconciliations and recap. Store closure actor/time, allow audited reopen, never auto-close merely on event end.

### Social, AI and scheduler design

1. One global composer, calendar, approval queue, history, previews, failures and metrics under Posts, with workspace filters. Keep provider adapters and the existing Cron URL. Preserve approved captions, ordered media IDs and versions, alt text, link expansion, destination account, schedule and content hash on the job. Use scheduled_at for approved intent, retry time separately. Parent status and earliest time are summaries.
2. One versioned registry over copilot_actions for both existing dialects. Map add_tasks, add_packing_items and the two upsert actions to typed task commands. Use stable local parent handles for proposals, not labels. Map existing social actions and composer patches to individually editable, rejectable recommendations. Validate strict schemas again server-side, then authorize targets and current versions. Minimize context by field and user intent. Never send provider secrets, reservation codes or full unrelated records. Treat web and image content as untrusted. No generated SQL, provider access or unconstrained operations.
3. Preserve voice with approved Dusk examples. Suggest per-platform copy, tags, mentions, CTA, ordered media, alt text and schedule separately. Use same-account, same-platform comparable metrics before generic evidence. Record sample count, metric definition, recency, format, local weekday/time, event relevance, competing queue items, recent cadence, audience data if authorized, alternatives, reasoning, uncertainty and conflicts. Separate impressions from reach. Do not compare heterogeneous platform totals as unique people. When measured history is insufficient, require low confidence. Use UTC storage and IANA display, normally America/New_York. Reject nonexistent DST times and disambiguate repeated ones. Never defer time-sensitive news beyond its window or expand frequency automatically.
4. Applying text never authorizes sending. Validate a separate explicit schedule decision against a working authorized connection and each rendered variant. Require fresh approval for materially edited caption, media, link, destination or time. Immediate or already-due schedules require the sensitive confirmation and fresh action-bound reauth. Claim proposal, consume grant, write and log within one transaction. Record failed outcomes without changing another user's audit history.
5. Atomically claim only a still-due approved version with a lease and stable job ID. Bind provider idempotency key where supported. Lock editing while in flight. Persist receipt before reconciling parent or notifying. Retry only definite non-acceptance with bounded backoff. If acceptance is uncertain, preserve provider/container IDs, suspend retries, reconcile via authorized provider lookup or human inspection, record the decision and resume only once. A lease timeout does not prove a failed send. No exactly-once guarantee for providers lacking idempotency. Import permitted metrics with a unique provider/sample key. No new polling by default.

### Donk Toss Live release design

**Rule authority.** Obtain the organizer-approved version and signed examples for each tournament format. Verify ordinary scoring, cancellation order, multipliers, bonuses, special outcomes, response opportunities, skunks, instant wins, ties and dispute handling. Do not infer a threshold or award from promotional copy.

**Single authoritative write.** In a typed server handler authorize the active referee assignment and load match version and pinned rules. A pure TypeScript reducer computes a proposed next state from the validated input and previous state. A service-only transaction locks assignment and match, rechecks permission, expected version and rules hash, deduplicates request ID with payload hash, appends actor/time/input/outcome and commits the new version, score, winner and bracket advancement together. Same request returns its prior result, altered reuse fails. Stale new requests reload and require review. Corrections append compensating actions with reason. Supervisor review is required when downstream matches have started. Never silently rewrite played rounds.

**Interfaces.** Mission Control uses the project deployment for configuration, seeding, registration with public display aliases, court assignment, referee rotation, disputes and result lock. Referee PWA shows court, match, current state, connection status, large throw controls, special actions, round confirmation, pending acknowledgement and undo. Fullscreen and embeddable display consume the same safe versioned snapshot with round, names, throw order, score, special announcement and winner. No private roster in public data. Explicit session scope prevents cross-talk between independent tournament sessions. Do not assume age policy from the title.

**Resilience.** Start with authoritative snapshot reload, bounded polling during live matches only and connection-age indicator. Add Supabase Realtime as an invalidation hint on a safe session-scoped channel after subscription isolation tests. Refetch on reconnect and sequence gaps. Never stream raw match actions publicly. Retain unsubmitted action ID and base version locally, mark pending or offline prominently and clear local sensitive data on logout. Resume only after matching server state or explicit conflict resolution. No device reports remote confirmation without an acknowledgement.

**Fallback drill.** Assign a lead per session. If acknowledgement stops, freeze electronic scoring on the affected court, mark display stale, read back last confirmed round/version and switch to numbered paper sheets with two-person confirmation. Keep one writer per court. On recovery compare server receipts with paper, enter only missing actions as supervised corrections, verify scores and bracket with both officials, then explicitly resume. If rules, access or connectivity gates fail, operate manually and defer public live scoring.

## D · Functional preservation matrix

Each row is a regression requirement. Nothing is approved for removal.

| Capability | Current baseline | Target and acceptance check |
|---|---|---|
| Convention Directory | Directory review, search and refresh. | Review ANE in place. Replay same occurrence twice, one ID. Different occurrence in same year survives. Manual locks and private bookings unchanged. |
| Deployment Operations | Event, optional prep, Alpha8 workspace and Alpha92 index. | Same ID via global and contextual links. Concurrent activation returns one pair. Archive/reactivate preserves children. |
| Next Stop | Selected poster route, references, copy, saved background, validation, generated history. | Retain poster workflows and add date-derived public next stop. Changing an approved session marks relevant assets stale. |
| Readiness | SQL 55/10/35, legacy estimates and UI counts. | Compare old/new on examples. Single score source, no GET writes, no duplicate leaf. |
| Packing | Required tree, quantity, notes, loadouts. | Filtered tasks. Mobile toggle reflected everywhere, quantities and parent lineage preserved. |
| Tasks | Task tree, relative deadlines and templates. | One authorized mutation. Test hierarchy, overdue filters, invalid cycles, owner labels and optional items. |
| Budget | Cost status, amounts, currencies, private booking amounts. | One ledger. Reconcile totals by currency and context with no estimate duplication. |
| Travel, accommodation and badge | Private prep records and timing controls. | Preserve IDs, offsets and confirmations only for authorized operators. Negative public/cache checks. |
| Scheduling | Availability, printing, work blocks, overrides, trip offsets, sub-events, calendar contract. | Shared session in every view, timezone and DST tests, preserve external IDs and reminders. |
| Where to Find Dusk | Appearance flags, manual lines, suiting inheritance, poster-specific order. | Same safe projector, exclusion for private, cancelled and not-going records, approved text only. |
| Special Projects | Project schema and public Donk page. | Permanent page with zero or many links. Both navigation paths resolve one project deployment. |
| Case Studies | Date-based archives, independent case studies and drafts. | Preserve standalone rows and old URLs. Concurrent draft creation gives one unpublished row. |
| Social Dispatch | Master, ordered media, variants, drafts, previews, queue, history. | Same IDs from all entry points. Verify each provider separately including assisted Snapchat. |
| Chaos Copilot | Thread history, proposals, approvals, grants, analysis and attachments. | Existing pending action can still be reviewed. Double approval executes once. Invalid scope rejected before context load. |
| AI copywriting | Structured composer review and global copy actions. | Editable recommendations by variant, approved brand examples, no schedule effect from copy acceptance. |
| AI timing | Historical hour buckets, web/general basis, confidence. | Empty samples force low confidence. Surface conflict, alternative, rationale, expiry and DST choice. |
| Scheduled publishing | Cron, per-platform overrides, bounded retries. | Fake clock and provider simulate overlap, stagger, material edit, crash and lease expiry. One confirmed send per authorized job. |
| Receipts | Provider IDs, responses, published payloads and parent summaries. | Existing provider IDs and historical fields unchanged. Ambiguous outcomes held. No requeue on rollback. |
| Analytics | Snapshot ingestion and display. | Authorized same-platform samples deduplicate. Missing remains unknown, zero is a real value only when measured. |
| Media and brand | Library, direct and junction links, brands, posters and private uploads. | Preserve ordering, alt, overrides and fallback. Draft originals inaccessible without permission. |
| Notifications and integrations | Channel preferences, push, email and external contracts. | One eligible delivery per occurrence/channel. Expired rows do not send. No Make polling restart. |
| Other public and account tools | Auth/recovery, shop, quotes, map, links, preferences, PWA. | Smoke-test redirects, public visibility, validation, subscriptions and role restrictions. No live submission in test. |
| Donk Toss Live | Planned. No verified tournament application. | Two independent sessions, complete simulated tournaments, replay, corrections, reconnect, rotation and manual drill. |

## E · Risks and dependencies

H/M/L describe comparative scope of impact, complexity, data migration risk and live operational risk. Risk is pre-mitigation. ANE gate means required for the affected capability to go live.

| Work | Impact | Complexity | Migration | Operations | Depends on | Reversibility | ANE |
|---|---|---|---|---|---|---|---|
| Authorization and public fields | H | M | M | H | Real admin enrollment and reader inventory | Stage grants after new readers. Fail closed on rollback. | Gate |
| ANE verification and identity | H | M | M | H | Official source and reviewed conflicts | Restore prior references and reader flags | Gate |
| Lifecycle and case creation | H | M | L | H | Draft-creation test, closeout policy | Versioned function rollback, hold auto-close | Urgent |
| Project links and sessions | H | M | L | M | Verified edition and ownership | Additive, hide feature, retain rows | Gate |
| Tournament scoring | H | H | M | H | Rules, format, referee scope | Freeze writes, replay log or paper | Gate |
| Live display and PWA | H | M | L | H | Match API and venue rehearsal | Snapshot mode, manual board | Gate |
| Unified tasks and readiness | H | H | H | M | Direct-edit repair, templates, formula | Shadow reads and source mapping | Defer migration |
| Social and AI | H | H | H | H | Account evidence, immutable approval and fake provider | Hold uncertain jobs, preserve dispatcher state | Preserve now |
| Workspace and public redesign | M | M | L | M | Canonical reader, content permissions | Old routes behind flags | Minimal embed only |
| Automation cleanup | M | M | M | H | Delivery audit and dependency evidence | Single scheduler, restore prior handler | No broad cutover |
| Release and recovery | H | M | L | H | Backups, trained officials, simulated load | Last safe build and manual mode | Gate |

## F · Migration and implementation roadmap

### Migration protocol for every ticket

1. **Baseline.** Capture the actual deployment revision and catalog fingerprint. Verify restore capability in isolation, permissions, counts and audit retention. Record a private migration manifest with old table/ID, proposed table/ID, evidence, decision, operator, version and time. Keep unresolved matches separate. Use synthetic fixtures and anonymized staging with providers, Cron and outgoing hooks disabled. Never copy live tokens or scheduled jobs to an executable test queue.
2. **Expand.** Add nullable links or new tables with default-deny policies first. Keep old readers and URLs. Compare schema against the real prerequisites, review FK delete actions, validate existing duplicates and orphans. Check locks and a bounded write fence around conflicting activation. No full historical script replay.
3. **Backfill by explicit lineage.** Preserve existing series, edition, catalog and event mappings. Never rematch by year alone. Verify ANE's own primary source and alias, compare local-day semantics, retain non-conventions. Quarantine ambiguous same-name rows, case slugs, duplicate external IDs, cost matches and project assignments for review. Confirm one-to-one counts before unique validation.
4. **Translate task trees in staging.** Map packing label → title, category/quantity → packing metadata, packed → done/todo, required → required and readiness eligibility, parent_item_id → mapped parent_task_id. Retain source, notes, order, due dates, template ancestry and all external identifiers. Preserve UUIDs if collision-free, otherwise persist a deterministic one-to-one crosswalk. Unknown completion times remain unknown. Build IDs before linking children. Validate counts, graph, eligible leaves, group totals and repeat execution. Do not infer duplicates from similar titles.
5. **Shadow, then switch one writer.** Compare projections, public HTML, URLs, timezone boundaries, grants, counts, totals, audit records and elapsed job times. Reconcile changes since baseline in a short scoped write fence. Keep a single authoritative writer per entity, use compatibility adapters for old clients. Never count old packing and mapped tasks concurrently in triggers. Switch scoring source atomically with the writer. Keep old columns read-only until approved retirement.
6. **Protect publishing throughout.** Avoid touching jobs in unrelated migrations. Before a queue change capture IDs, state, approved version, effective UTC times, attempts, scheduled payload and receipt hashes. Recheck for new jobs and in-flight claims. Drain only the changing consumer if necessary, keep Cron and other branches operating, prevent two dispatchers, compare every row at handoff and observe the first due run. Never reconstruct the queue from parent posts. Preserve failed and approved states. Record unexpected remote outcomes for investigation.
7. **Rollback.** A missing ID, public leak, duplicate claim, wrong score or unapproved diff stops cutover. Disable only the affected feature, quarantine writes, reconcile delta logs through the old mapping, restore compatible readers and verify counts plus permissions. Retain new rows and audit trails. No database-wide rewind across external sends. Restore backups into isolation and reconcile if necessary. Deletion of redundant structures, cron contracts, copies or dependencies needs a separate reviewed proposal and explicit approval.

### Milestones and discrete tickets

Rehearse full operations before the release freeze. Prioritize permissions, verified scoring, safe recovery and paper continuity. Defer visual enhancements, analytics expansion and unrelated data consolidation if the rehearsal window tightens.

| Ticket and objective | Files or systems and dependency | Proposed change | Acceptance and test | Migration and rollback |
|---|---|---|---|---|
| 0A · Protect the baseline | Auth, Alpha7, Alpha8 and fixture scripts. Needs approved role model. | Add two-operator regression harness and central actor checks. | Known operator succeeds, viewer/other owner denied. No unauthorized privileged read. | No data changes. Hold access closed if rollback needed. |
| 0B · Resolve event evidence now | Directory admin, ANE organizer and rules owner. Independent of 0A. | Record official date precision, venue, timezone, slots, age rules, tournament format and versioned examples. | Owner signs source and disputed rulings. Existing occurrence matched once. | Review packet only. Leave unverified facts untouched. |
| 0C · Protect public readers | repository, incident-report, Next Stop, media, grants. Needs reader inventory. | Define a public projection, separate draft storage and test publication rules. | Anonymous, direct object, cache, private parent and unpublished child negative tests pass. | Add safe view and staged grants. Revert reader to last safe view or withhold content. |
| 0D · Verify operational behavior | Workspace records, readiness and case creation. Needs isolated v31 fixture. | Validate task status, keep reads free of side effects, validate draft creation, distinguish date from closure. | Toggle persists and SQL recomputes once. Two concurrent draft requests yield one draft. Isolate failures between deployments. | Separate code and reviewed function changes. Keep existing cases. Restore prior safe handler and hold auto-completion if needed. |
| 1A · Canonical ANE pair | Directory server, Alpha8 deploy, Alpha92 events, admin events and catalog deploy. Depends 0A/B/D. | Verify existing edition through review, guard duplicates, create/reactivate transaction, introduce shared effective facts reader. | Parallel requests reuse IDs. Non-conventions unaffected. Compare date-only, cancelled, missing-end and same-year fixtures. | Add index, archival fields and alias only after checks. Roll back reader and restore reviewed mappings. |
| 1B · Two private sessions | projects, new link, sub-events, Alpha9 and dashboard. Depends 1A and 0A. | Create one permanent project and one project deployment in staging. Add two independent session contexts with validated ownership. | Two entry paths return identical link, mismatched prep rejected, prior session history unchanged. | Additive FK and unique pair. Disable routes and preserve session records. |
| 3A · Rules and test vectors | Proposed src/lib/donk-toss and fixtures. Depends 0B only. | Implement pure versioned reducer against authoritative examples. | Unit and property tests for every rule branch, order of operations, disputed outcomes, ties, response windows, terminal states and replay. | Code only. Pin previous rules per match. Unverified rules block electronic play. |
| 3B · Tournament core | Session schema, assignment checks and typed match command. Depends 1B and 3A for scoring. | Entrants, approved bracket format, courts, referee scope, atomic log, undo and advancement. | Two concurrent courts, simultaneous same-version requests, duplicate retries, revocation, stale undo, byes and round advancement tested. | Add restricted tables and transaction. Freeze and replay, never truncate history. |
| 3C · Devices and display | Session dashboard, manifest, service worker, public projection and Realtime. Depends 0C and 3B. | Mobile remote, fullscreen scoreboard, embeddable display, snapshot recovery and stale indication. | Real phones and projector. Disconnect, reconnect, stale device, duplicate tap and reassignment. No cross-session update. | Optional safe channel only. Switch to snapshots or paper. |
| 8A · ANE go/no-go | Mission Control, hosts and officials. Depends 3C. | Simulate two entire tournaments, backup restore and paper recovery. Check schedule, reminders and social queue passively. | Replay equals final scores and bracket. Both sessions isolated, staff can recover without development tools. Record sign-off and freeze. | No production reset. Disable remote/display and use printed sheets if gate fails. |
| 2A · Unified task migration | prep_tasks, packing_items, templates, Alpha8 and Copilot. After ANE unless isolated. | Translate trees and proposals. Provide one master list with filtered mobile controls. | Source crosswalk complete, template instantiated twice independently, completion consistent from every view. | Backfill shadow rows, switch one writer. Reverse-map deltas before reverting. |
| 2B · Readiness parity | SQL helpers, summary, badges and con-ops. Depends 2A and formula approval. | Compare grouped 65/35 against historical score, switch canonical calculation. | Validate all examples, optional leaves, empty and exempt cases, no duplicate scoring. | Keep old scores as historical snapshots. Revert compatible function and recompute once. |
| 4A · Workspace consolidation | DashboardNav, Alpha8/92, Posts, media, schedule and ledger. Depends 1B. | Three contextual loaders with typed parent IDs, authorization and shared tabs. | Navigate from both directions. Aggregates match source IDs and budgets by currency. | Add context FKs only where needed. Restore previous links without moving data. |
| 5A · Public modules | App routes, archive, incident-report, DonkHero, poster generation. Depends 0C and 4A. | Code registry, lifecycle layouts, canonical URLs, safe next stop, recap links. | Golden pages for private/unlisted/public, past/current/future, projects on/off, age restrictions, old slugs and map. | Add only reviewed aliases/visibility. Revert flag and cache safely. |
| 6A · Social safety | Posts API, jobs, reconcile, adapters, tick. Preserve now, major changes after freeze. | Approval hash, scoped connection resolution, leases, attempt reconciliation, individual clocks. | Fake provider handles partial success, token expiry, timeout, receipt-write failure, stagger and conflicting approval. No duplicate external replay. | Add nullable metadata, compare job manifest before/after. Revert to single compatible worker, hold unknowns. |
| 6B · Shared Copilot and evidence | Alpha7, global chat, review-context, PostManager and metrics. Depends 6A and 0A. | Unified typed review registry, edit/reject, recommendation confidence and calendar. | Legacy pending approvals survive. Invalid media IDs, malformed model output, DST and stale target tests. Copy cannot publish. | Version actions and preserve old decoders. Disable new generator independently. |
| 7A · Automation and debt | Tick, Make contracts, notification helpers, CI and docs. Depends on consumer inventory. | Monitor child outcomes, catch up valid reminders, define delivery expiry, fix lint/build reproducibility and baseline SQL. | Fault-injected tick, expired rows never sent, no second poller, clean fixture restore and checks. | Scope dedupe change first. Roll back individual branches. Separate approval before any removal. |
| 8B · Wider release | Staging, Vercel, Supabase and release checks. Depends on each affected ticket. | Rehearse additive migrations and restore, full permissions and URL matrix, staged rollout and monitoring. | Compare snapshots, run complete regression, check planned delivery and live fallback. Deployment owner signs off. | Keep compatible builds and forward recovery script. No destructive rollback. |

## G · Proposed architecture decisions and approvals

| ADR | Recommendation and rationale | Alternative and approval needed |
|---|---|---|
| 01 · Application | Keep one Next/Supabase app with shared functions and typed project modules. Existing stack already serves all surfaces. | Separate live app duplicates identity and deploy work. Approve one product with scoped referee access. |
| 02 · Identity | Edition remains authoritative. Event is unique participation identity, prep its private extension. Project deployment links directly to edition to allow a project without a personal prep. | Linking only to prep simplifies joins but forces personal planning. Confirm one Dusk deployment per edition across operators and whether a project session must always have a prep. |
| 03 · Publication | Private by default for new records, explicit public derivatives, unlisted direct-only. Separate activation, public timing and closeout. | Confirm allowed age gate, consent/display names, moderation, release authority and historical retention. Define the shared-record policy. |
| 04 · Tasks | One tree with grouped operational scoring preserves historical emphasis and removes the second list. | Approve group weights, waiver semantics, critical gates, empty/N/A policy and budget-by-count proxy after shadow comparison. |
| 05 · Publishing | One Cron plus authorized native adapters, one job per post/platform, conditional versioned approval. Keep scheduling consolidated. | Approve notification retention, priority of provider support, any metric scopes and handling of unresolved sends. Multiple accounts per platform require a future uniqueness decision. |
| 06 · Tournament | Server-only deterministic calculation, transaction plus log, two sessions, verified rollback and paper fallback. | Confirm rules owner, authoritative text, session-specific variants, bracket/capacity, referee authority, disputes and venue conditions. No unsourced scoring defaults. |
| 07 · Retirement | Preserve all legacy routes, cases, jobs, assets and history until measured cutover. | Explicit separate approval required for any deletion, external scenario removal, disabled workflow or irreversible schema cleanup. |

### Release gates for the ANE lead

- **Before staging** — identify a known administrator and recovery path. Confirm which legacy records can be shared. Attach the edition evidence and both session approvals to the review. A date-only record cannot establish a throw time.
- **Before live rehearsal** — pin the signed rules hash to each session. Assign two distinct sample courts, swap a referee mid-match and verify the prior referee loses write authority. Run independent sessions with overlapping action IDs and no cross-talk. Confirm the public stream excludes roster contact and restricted material.
- **Before travel** — compare paper result, replayed action log, final match, bracket and public display. Require zero unexplained differences, zero duplicate points and zero unauthorized writes. Check venue network, projector, spare devices, charging, printed brackets, rules and a named manual lead. Test how the operator suspends broadcasting without losing match state.
- **During freeze** — no unrelated schema cutover, provider migration, AI auto-approval or paid polling. Monitor job ages and receipts. Publish a result only after an authorized review.

### First implementation assignment for review

**Ticket 0A — deployment access regression tests.** Deliver a focused pull request with synthetic fixtures for a convention edition, deployment, prep and multiple operators. Confirm the authorized owner can read and manage the intended deployment. Cover anonymous, viewer, cross-owner, administrator, unassigned and revoked cases. Denied requests must disclose no private data, perform no domain writes and call no AI or provider. Typecheck and run isolated release tests. Keep production configuration, account provisioning, schema and publishing jobs outside this assignment.

## Verification appendix

### Verification log

| Check | Result and boundary |
|---|---|
| `npm ci --ignore-scripts --no-audit --no-fund` | Installed in separate archive only. No changes to repository lockfile. |
| `npm run typecheck -- --incremental false` | Pass. |
| `node scripts/verify-alpha-v30.mjs`, `verify-alpha-v31.mjs` and `verify-alpha-v31-1.mjs` | Structural checks passed. |
| `node scripts/verify-alpha-v31-2.mjs --database` | 18 top-level checks passed on retry. No production connection. |
| `npm run lint` | Failed, outdated CLI. |
| `npm run build` | Worker bind denied twice. |
| `npm run build -- --webpack` | Passed, 72/72 reported by the static generation step. No Supabase keys. |
