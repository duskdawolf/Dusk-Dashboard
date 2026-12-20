# Dusk Induskries · Phase 0 architecture review

**Public edition · 17 December 2026 · Alpha v31.2 · Revision 2**

This edition includes the revised proposal, diagrams, acceptance checks and implementation plan. It omits live account information, production inventories, private planning details, run histories, and specific security findings. **CURRENT** describes the audited code. **PLANNED** identifies proposals requiring review. This is a design reference and does not authorize deployment or removal of any feature.

## Decision brief

**Recommendation for review — build a clean operational schema alongside the current application, then switch once.** Keep the existing Supabase project, directory, accounts, provider connections, publishing records and scheduler. Start new operational tables empty except for explicitly verified setup. Deliver the tournament workflow first. The operational reset can wait until after the event if timing is tight.

**Approval status · PLANNED.** This revision supersedes the earlier historical-data migration plan. The Phase 0 observations remain a dated baseline. Discarding old records is optional. No deletion, migration, provider action, production reset or backup is being performed by this review. Before any destructive step require explicit approval of both the revised plan and the exact reset scope, plus a current backup successfully restored in isolation.

| Strategy | Work required | Risk and disposition |
|---|---|---|
| Convert every legacy row incrementally | Maintain crosswalks, dual readers, write compatibility, hierarchy translation, orphan review and historical score comparisons. | Useful when history must survive. Most of that work no longer earns its cost. |
| **Clean operational tables with selective retention** | Keep protected services in place. Build against a small new model, test the features with synthetic data and prove that protected dependencies survive. | **Recommended.** Avoids converting disposable data. Remaining risks are broken references, incomplete replacement features and concurrent external activity. Require restore and cutover rehearsals. |
| Replace the whole Supabase project | Recreate identity, OAuth, permissions, secrets, storage URLs, provider state, callbacks and scheduler. | Highest risk of losing access or sending twice. Reject. |

**What changes for ANE.** Verify the existing directory edition in place. Use a permanent project, one project–edition relationship and two independent sessions. Get the rules approved in parallel with building the access and display path. Neither the operational reset nor the full workspace and website redesign belongs on the tournament critical path.

**What stays.** Preserve each capability through a release test. Keep a record only when it is authoritative, needed by a protected workflow, externally referenced, covered by a retention duty or explicitly selected. An unclassified dependency blocks its own removal. It does not block unrelated development.

## A · Current architecture and evidence

This section records the original audit. Its observations describe the baseline. Any earlier mitigation priorities apply only while those paths remain live. Sections B through G govern the proposed design and release order.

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

## B · Selective retention and ownership

The classifications below describe the proposed scope. They do not constitute a deletion list. “Start empty” means omit that history from the new model. It does not imply permission to destroy the source. Use a positive list of approved objects and rows. Anything absent or ambiguous remains protected.

| Boundary | Decision | What must be true before cutover |
|---|---|---|
| Supabase Auth, profiles and account configuration | **Keep in place.** Preserve user IDs, roles, account preferences, operator timezone, work settings, subscriptions, notification preferences, brand configuration and associated assets. | Test sign-in, recovery, administrative access and ordinary user denial. Preserve callback URLs, sign-in settings and identity relationships. Never restore spent or expired authorization grants as usable. |
| Convention Directory | **Keep canonical data and integrations.** Retain series, editions, field provenance, aliases, official source approvals, hotel facts and visibility, overrides, candidate review state and relevant refresh state. | Preserve identifiers and occurrence keys. Test official ingestion, conflict review, manual edits, retries, discovery and unchanged import twice. No silent promotion or new ANE identity. |
| Integrations and publishing | **Keep in place.** Preserve connection owners, encrypted credentials and decryption keys, OAuth routing, provider settings, sender identities, Cron and Vault references. Keep `posts`, `post_platforms`, `post_media`, `post_metrics` and associated evidence intact at the initial switch. | Compare every destination ID, state, account, approval, scheduled UTC time, provider ID, receipt, attempt state and published payload. No credential values in reports. Avoid exporting a second runnable queue. |
| Protected content and media | **Keep all dependencies.** Preserve remote posts, issued links, public assets referenced by posts, published pages, scheduled work, directory or branding, their object bytes, order, alt text, bucket paths and permissions. | Verify each stable URL or reviewed replacement and identical content where required. Check embedded links and provider responses beyond foreign keys. A storage metadata backup alone is insufficient. |
| Deployments and planning | **Start empty.** Legacy event/prep history, tasks, packing, budgets, personal registrations, travel, lodging, reminders, copied facts and readiness snapshots need no import. | Exclude protected dependencies, genuine new work and external obligations. Never cancel a booking, calendar event, order or notification subscription as a database side effect. |
| Projects, sessions and history | **Start empty where unprotected.** Recreate approved project definitions and sessions directly. Omit optional past activity, orphan reports, case narratives and unused generated posters. | Preserve externally referenced pages and assets. Newly recorded scores, undo, disputes and referee assignments are protected from any subsequent cleanup. |
| Drafts, Copilot and reusable templates | **Optional.** Unsent, never-attempted, unapproved, unreferenced drafts may be selected later. Omit obsolete private threads, attachments and custom task/loadout contents if approved. | Preserve approval evidence, audit requirements, linked jobs and account-level settings. Retire obsolete proposals explicitly so they cannot execute against new IDs. Keep template functionality and any curated defaults. |
| Other systems | **Outside reset.** Shop, orders, quotes, customer records, unrelated application settings, security history, backups, delivery evidence and third-party systems. | Any future change requires separate examination. No broad deletion by age, status, schema or bucket. |

### Publishing is a dependency boundary

[Job loading](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/lib/social/jobs.ts) resolves post text, event context and ordered media. [Link formatting](https://github.com/duskdawolf/Dusk-Dashboard/blob/438e7b6ec4d1476d1002e6bdf8ba97caed0af175/src/lib/social/deployment-link.ts) uses the event slug, start time and current clock. A lost relationship can alter the eventual message even if the platform row survives. Existing generated links use `/chaos/{slug}`. Preserve their published destinations or serve a small approved archival page. Do not redirect unrelated historical links to the newest edition.

1. **Trace outward and inward.** Inventory dependency edges in SQL, views, triggers, API selects, object paths, inline URLs, webhooks and external accounts. From each protected destination keep its parent, sibling jobs, approval and audit chain, ordered attachments, dependencies and outcome evidence. A draft parent with one published destination is protected. An object with unclear reuse stays put.
2. **Classify by external effect.** Published or receipted means immutable and never enqueue. Approved, staged or scheduled means keep the job, ordering and exact intent. Never promote assisted publishing. In flight, previously attempted, failed with unclear outcome or missing a receipt means preserve and reconcile. Check provider evidence before any retry. An ambiguous result is held for human resolution.
3. **Decouple deliberately.** Compare the exact rendered payload using a fixed clock at intended send time, including link, connection and media versions. Keep verified approvals intact. Where past approval cannot be proved, hold and request renewed review. Persist a minimal immutable approved payload or historical permalink only when needed. A changed caption, link, media, account or time needs explicit approval. Keep a required source dependency untouched until equivalent behavior is proven. No perpetual legacy lookup in new operations.
4. **Protect execution.** Preserve a single queue and dispatcher. Check due time, approval version and status atomically, record provider response durably, keep retries separate from approved time, and reconcile uncertain claims. A timeout or old lease does not prove non-delivery. Prevent external calls from staging, restores, previews and retired workers. Keep paid polling off.
5. **Prove conservation.** Compare the pre/post destination manifest and the append-only set of intervening real receipts. Require no lost IDs, state regressions, duplicate deliveries, changed payloads or timing shifts. Compare clock-normalized due work separately from legitimate sends during the window. Never test by republishing an existing post.

## C · Minimal target architecture

Keep the Next.js modular monolith, one Supabase project, one Auth system, one authoritative publishing queue and one scheduler. Use an isolated test database for development. Introduce new operational relations beside retained infrastructure with explicit grants. Ship one application interface to them. No permanent second backend, shadow writer, generic workspace table, arbitrary polymorphic ID or database page builder.

### Proposed relationships

```mermaid
erDiagram
    SERIES ||--o{ EDITION : identifies
    EDITION o|--o| DEPLOYMENT : participation
    PROJECT ||--o{ PROJECT_DEPLOYMENT : activates
    EDITION ||--o{ PROJECT_DEPLOYMENT : hosts
    PROJECT_DEPLOYMENT o|--o{ SESSION : schedules
    DEPLOYMENT o|--o{ SESSION : schedules
    PROJECT o|--o{ SESSION : schedules
    SESSION ||--o{ COURT : allocates
    SESSION ||--o{ ENTRANT : registers
    SESSION ||--o{ MATCH : contains
    MATCH ||--o{ MATCH_ACTION : records
```

Each session has **exactly one** of the three incoming owners. A project session at a convention points only to its project deployment. It appears on the convention schedule through the edition join. None of these screens inserts a second session.

| Relation or feature | Smallest useful shape and invariants | Replaces or avoids |
|---|---|---|
| Existing series and editions | Stable series slug, unique (series_id, edition_key), aliases, official facts, provenance and verified timezone. Resolve public occurrence alias within series. | No yearly series, year-only key or downstream copy of convention dates, venue, branding or theme. |
| `deployments` | One Dusk participation with unique non-null edition FK for conventions, owner, slug, activation/lifecycle, independent publication, suiting, objectives and operational fields. Use a checked kind. Non-convention deployments own their name, dates and place and have no edition FK. | Replaces the old event plus prep pair for new operations. Official fields for a linked convention are prohibited. Derive quarter, effective dates, workspace availability and next stop. |
| `projects` | Reuse existing permanent identity, unique slug, description, publication and approved capabilities. Can stand alone. | No project copies per edition or hardcoded project data. |
| `project_deployments` | Required project and edition FKs, unique pair, activation, visibility and edition-specific objectives/config only. | Direct edition ownership supports project participation without forcing personal travel or a private prep. No redundant deployment FK. |
| `sessions` | Title, start/end instants, location, submission, age policy and visibility. Checked owner as above. Allow no confirmed time only for private unscheduled drafts. Require valid times to publish or score. | One schedule replaces sub-event records with redundant parents. Submission and acceptance belong here. |
| Tournament extension | One pinned format, version and rule hash per tournament session. Separate entrants, courts, matches and ordered match actions because each is one-to-many. Scoped officials reference profiles and assignments. | Derive scores from replay, keep versioned current state for fast reads. No duplicate bracket, display, remote, statistics or rules service. |
| `tasks` | One status, type, optional quantity/category for packing, priority, due, required/eligible flags, assignee, completion and optional parent. Explicit FK owner among deployment, project or project deployment, or a validated general context. | Replaces packing items, prep tasks and competing readiness writers. Use the same task shape for reusable template items with one template owner. No separate loadout engine. |
| Ledger and logistics | One cost ledger with the same typed owner choices, amount, currency and status. Separate trip, stay and registration details where their fields differ. Link priced bookings to a ledger entry without summing a second amount. | No mirrored event/prep FKs, summary totals or competing budget inputs. Personal confirmations remain private. |
| Media, recaps and social | Keep the media asset identity and existing post-media order. One typed placement per asset and context for new public presentation. Recap content belongs to its deployment or project context. Posts attach to the most specific authoritative owner. | No direct-plus-junction media duplication, generated empty case rows or duplicated posts. Add a typed many-to-many link only for demonstrated multi-owner campaigns. |
| Shared capabilities | Retain the proposal, approval, provider and receipt infrastructure. One typed action registry with server validation. Use an append-only decision log for consequential changes without existing evidence. | No action adapters for disposable proposals, repeated AI systems or parallel authorization rules. |

**Minimum release boundary.** For the tournament-only release, reuse the directory and projects. Add the project–edition link, sessions, entrants, courts, matches, match actions and scoped assignments. Reuse Auth for actors. Defer the new deployment table if personal operations still use the old UI. In that case enable only project-owned sessions initially. Add deployment ownership at the operational switch. No tournament depends on an old prep ID. Enforce unique request IDs per match, ordered sequence numbers, same-session entrants and court, one active match per court and one active assignment per competitor.

**Data minimization.** Keep one source for each value. A tournament match records its two entrants and current version, the pinned rules are session-specific, and public scores derive from accepted actions. Normal operational read models do not need synchronization jobs. Make a separate table only when independent identity, multiple rows, privilege isolation or immutable evidence requires it.

Enforce FK deletion restrictions for authoritative and protected history. Use checked owner combinations, same-owner parent constraints, cycle prevention under concurrent edits and one writer per operation. Archive/reactivate the same deployment or project link. Derive pre-event/live/past display separately from authorized operational closure. Going past the end date never closes a deployment by itself.

### What disappears from the implementation

| Retire after consumers switch | One replacement |
|---|---|
| Legacy catalog as a second fact store, legacy planning links, copied fields, bypasses for old unverified deployments | Directory service. Move bundled discovery to candidate intake. Preserve source adapters, leases, reviewed aliases, field overrides and source auditability. Never infer verification from an import. |
| Overlapping Events, Con Prep, Alpha8/91/92 create/edit APIs and dormant managers | One deployment service and one route family, plus one session service. Preserve non-convention creation. No endpoint-per-version facade. |
| Packing CRUD, old task API, separate template builders, weighted SQL triggers and alternate application score updates | One task command, filtered views, reusable templates and a read-only readiness function. |
| Duplicated media relationships, stale poster copies and automatic draft case creation | Asset placements, a deterministic stale check and opt-in narrative content. Preserve approved poster rendering and required permalinks. |
| Parallel Copilot executors and historical proposal translators | A strict versioned action registry for new work. Preserve approved evidence independently of executability. |
| Old polling paths and unconsumed internal callbacks | One Cron entry point. Keep working external contracts, OAuth callbacks, calendar integration and receipts until usage is verified and replacements are tested. |

Delete obsolete code together with its last caller after tests pass. Inventory imports, cached clients, scheduled jobs, external consumers and database dependencies first. Keep applied migration history as an immutable record. Supply a reproducible clean baseline for new environments and a separate reviewed forward change for the existing installation. No replay of the historical SQL bundle into production.

### Contextual experience

The dashboard opens on active work with one **Add deployment** action. Selecting an official edition activates or reopens its unique record. Adding a permanent project finds or creates its one edition link. These actions automatically expose the relevant workspace. No second setup wizard, generated page record or background sync.

| Workspace | User action and result |
|---|---|
| `/conventions/{series}/{occurrence}` | See the edition, objectives and readiness, then tasks, travel, budget, schedule, projects, dispatches, media and recap. Aggregate each active project deployment once by edition. |
| `/projects/{slug}` | Maintain permanent rules, resources and work. See standalone activity, edition links and results. Works with no upcoming conventions. |
| `/conventions/{series}/{occurrence}/projects/{slug}` | Manage submissions, staff, sessions and live tools. Navigation from either parent resolves the same unique pair. |

Mission Control supplies authorized controls over the same queries. Global lists and contextual tabs share components. Each public page uses safe server projections and a small code registry keyed by context, activation, capability, audience, publication and lifecycle. The host page and every relevant ancestor must permit display. Exclude unlisted records from discovery. Verify age and staff permissions on server, storage and subscriptions. Keep private assets, financial details, bookings and staff records out of public payloads and caches.

Before an event show approved imagery, countdown and appearances. During it show shared Where to Find Dusk lines, current sessions and approved live modules. Afterward show locked results, approved galleries and optional recap. Derive Next Stop from active, published, eligible future deployment dates with a deterministic tie-break. Keep branding, poster generation, validation and downloads. No read initiates generation or publishing.

### Task scoring proposal for review

One master list with owner labels, hierarchy, fast mobile entry, and filters for packing, upcoming, overdue, high priority, incomplete and complete. Both views mutate the same versioned row and invalidate all related summaries. Aggregate direct deployment tasks plus linked active project-deployment tasks by unique task ID. Permanent project work stays separate unless explicitly allocated. Show project readiness as a filtered calculation, never as an additional parent score.

**Why a flat 65/35 split is risky.** With 100 packed leaves, one undone registration and fully budgeted costs, a flat formula would display 99% despite missing registration. This hypothetical illustrates why critical gates should stay visible.

**Recommended initial rule** — one task system, 65 operational points and 35 ledger points. Inside the operational term retain the observed 55:10 non-packing to packing balance until calibrated. Do not add a second packing bonus. Score eligible leaves only. Group eligible leaves by top-level objective within each type, average leaf completion inside each group then mean the groups. Splitting one kit into 30 items cannot outweigh another complete kit just by row count. Top-level standalone leaves each form a group. Show unresolved critical gates such as registration separately and block a “ready” label regardless of percent. No discretionary priority multipliers initially.

- Include required, eligible leaves. Exclude optional or waived leaves. Count done only, record a waiver reason for skipped required work. Evaluate structural leaf status before eligibility, so excluded children do not resurrect parents. Containers show progress but never score. Quantity tracks the requirement, and only a completed packing leaf earns its point.
- Let T, P and B be proportions. B counts the share of ledger rows budgeted or paid. Report cash coverage separately. Display currency totals, unbudgeted costs and payment gaps alongside. For applicable T and P, O = (55T + 10P) / 65. If one type is explicitly inapplicable, the other supplies O. Overall = round(100 × (65O + 35B) / 100). Drop explicitly inapplicable top-level components and renormalize remaining weights. Round once.
- Empty expected work is “unassessed” with denominator retained and zero contribution, never a green completion. If nothing can be assessed, show N/A. Explicit exemption requires an authorized decision. When all components apply, T=0, P=1, B=1 gives 45%. T=0.5, P=1, B=1 gives 73%. With packing explicitly exempt and the same T and B, 68%. No budget rows without exemption cap the displayed provisional score at 65%.
- Run acceptance tests on synthetic fixtures, including unusually deep trees, optional-only parents, cross-context moves, project deactivation, zero-cost cases and reversals. Derive a single summary or recompute it via one database function. Distinguish planning, packing and traveling cues from explicit closeout. At end date prompt for outstanding equipment, spend, reconciliations and recap. Store closure actor/time, allow audited reopen, never auto-close merely on event end.

### Social, AI and scheduler design

1. One global composer, calendar, approval queue, history, previews, failures and metrics under Posts, with workspace filters. Keep provider adapters and the existing Cron URL. Preserve approved captions, ordered media IDs and versions, alt text, link expansion, destination account, schedule and content hash on the job. Use scheduled_at for approved intent, retry time separately. Parent status and earliest time are summaries.
2. Use one typed task command in the shared copilot_actions registry. Classify packing by task type. Close or archive obsolete proposals before switching. Do not build translators for them. Use stable local parent handles for proposals, not labels. Map social actions and composer patches to individually editable, rejectable recommendations. Validate strict schemas again server-side, then authorize targets and current versions. Minimize context by field and user intent. Never send provider secrets, reservation codes or full unrelated records. Treat web and image content as untrusted. No generated SQL, provider access or unconstrained operations.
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

Each row protects behavior. Test with new fixtures unless a protected account, reference or external effect requires reconciliation. See section B for the only data retention rules.

| Capability | Current baseline | Target and acceptance check |
|---|---|---|
| Convention Directory | Directory review, search and refresh. | Review ANE in place. Replay same occurrence twice, one ID. Different occurrence in same year survives. Manual locks and private bookings unchanged. |
| Deployment Operations | Event, optional prep, Alpha8 workspace and Alpha92 index. | Same ID via global and contextual links. Concurrent activation returns one deployment. Archive/reactivate preserves children. |
| Next Stop | Selected poster route, references, copy, saved background, validation, generated history. | Retain poster workflows and add date-derived public next stop. Changing an approved session marks relevant assets stale. |
| Readiness | SQL 55/10/35, legacy estimates and UI counts. | Check formula examples against expected values. Single score source, no GET writes, no duplicate leaf. |
| Packing | Required tree, quantity, notes, loadouts. | Filtered tasks. Mobile toggle reflected everywhere, quantities and parent lineage preserved. |
| Tasks | Task tree, relative deadlines and templates. | One authorized mutation. Test hierarchy, overdue filters, invalid cycles, owner labels and optional items. |
| Budget | Cost status, amounts, currencies, private booking amounts. | One ledger. Reconcile totals by currency and context with no estimate duplication. |
| Travel, accommodation and badge | Private prep records and timing controls. | Test new bookings, offsets and confirmations with authorized operators. Negative public/cache checks. |
| Scheduling | Availability, printing, work blocks, overrides, trip offsets, sub-events, calendar contract. | Shared session in every view, timezone and DST tests, preserve external IDs and verify reminders without replaying old ones. |
| Where to Find Dusk | Appearance flags, manual lines, suiting inheritance, poster-specific order. | Shared appearance projection, exclusion for private, cancelled and not-going records, approved text only. |
| Special Projects | Project schema and public Donk page. | Permanent page with zero or many links. Both navigation paths resolve one project deployment. |
| Case Studies | Date-based archives, independent case studies and drafts. | Create, publish and withdraw a fresh recap. Preserve externally referenced links. |
| Social Dispatch | Master, ordered media, variants, drafts, previews, queue, history. | Same IDs from all entry points. Verify each provider separately including assisted Snapchat. |
| Chaos Copilot | Thread history, proposals, approvals, grants, analysis and attachments. | New actions are editable and reviewable. Obsolete actions cannot run. Double approval executes once. Invalid scope rejected before context load. |
| AI copywriting | Structured composer review and global copy actions. | Editable recommendations by variant, approved brand examples, no schedule effect from copy acceptance. |
| AI timing | Historical hour buckets, web/general basis, confidence. | Empty samples force low confidence. Surface conflict, alternative, rationale, expiry and DST choice. |
| Scheduled publishing | Cron, per-platform overrides, bounded retries. | Fake clock and provider simulate overlap, stagger, material edit, crash and lease expiry. One confirmed send per authorized job. |
| Receipts | Provider IDs, responses, published payloads and parent summaries. | Existing provider IDs and historical fields unchanged. Ambiguous outcomes held. No requeue on rollback. |
| Analytics | Snapshot ingestion and display. | Authorized same-platform samples deduplicate. Missing remains unknown, zero is a real value only when measured. |
| Media and brand | Library, direct and junction links, brands, posters and private uploads. | Preserve ordering, alt, overrides and fallback. Draft originals inaccessible without permission. |
| Notifications and integrations | Channel preferences, push, email and external contracts. | One eligible delivery per occurrence/channel. Expired rows do not send. No Make polling restart. |
| Other public and account tools | Auth/recovery, shop, quotes, map, links, preferences, PWA. | Smoke-test redirects, public visibility, validation, subscriptions and role restrictions. No live submission in test. |
| Donk Toss Live | Planned. No verified tournament application. | Two independent sessions, complete simulated tournaments, replay, corrections, reconnect, rotation and manual drill. |

## E · Risks and release gates

| Decision | Impact / complexity | Migration / operational risk | Dependency and recovery | ANE priority |
|---|---|---|---|---|
| Preserve directory, identities and configuration | High / moderate | Low / high | Test sign-in and approved source updates. Hold cutover if identities or provenance change. | Immediate |
| Separate new operations | High / moderate | Low for discarded history, high for shared links / moderate | Fresh schema fixtures, authorization and dependency inventory. Keep previous release available. | Narrow slice now |
| Release live scoring | High / high | Low before play / high during play | Signed rules, assigned officials, rehearsal and replay. Freeze affected court and switch to paper on mismatch. | Critical |
| Move task, logistics and public features | High / moderate | Low / moderate | Behavior tests replace row comparisons. Revert UI only when compatible with current writes. | After live gates |
| Detach protected publishing and asset references | High / high | High / high | Per-job and object manifest. Hold ambiguous jobs and keep required dependencies intact. | Always protect |
| Retire routes, functions and old data | Moderate / moderate | High / high | Zero remaining consumers, scope approval and tested restore. Defer destruction if uncertain. | Outside freeze |

## F · Revised implementation roadmap

### What changes from Phase 0

| Previous phase | Revised disposition | Work eliminated |
|---|---|---|
| 0 · Audit | Keep the evidence. Replace the old migration assumptions with this proposal. | No second general audit. Refresh only change-sensitive dependencies before release. |
| 1 · Data foundation | Reduce to verified directory references and the clean deployment, project and session model. | No event/prep crosswalk, historical deployment backfill, case-to-event matching or fuzzy reconciliation of disposable operations. Directory identity checks remain. |
| 2 · Unified tasks | Build directly on a clean table after the live path. | No packing conversion, parent-ID remap, old template translation, dual updates, historical score reconciliation or legacy action shims. |
| 3 · Donk Toss Live | Move to the first vertical release. Run rules verification and access work in parallel. | No dependency on task migration, public redesign or production reset. |
| 4 · Workspaces | Fold route composition into each feature. | No standalone workspace migration, synchronization or mirror records. |
| 5 · Dynamic public site | Build the live projection first. Complete reusable editorial modules later. | No historical case, gallery or poster reconstruction. Only preserve links and assets with active or external obligations. |
| 6 · Social and AI | Split into immediate publishing protection and later optional recommendation improvements. | No queue recreation, provider reauthorization project, draft import or old proposal decoding for discarded content. |
| 7 · Cleanup | Delete superseded code at each verified switch. Make destructive retirement a separate final decision. | No long-lived adapters, repeated polling or indefinite dual operation. |
| 8 · Readiness | Test continuously with distinct tournament and operational release gates. | No single all-platform release blocking the first tournament. Backup, access, publishing and recovery tests remain mandatory. |

### Delivery order

Each row is a separate reviewable assignment. Paths identify systems to touch when implementation is authorized. No part of this sequence authorizes execution now.

| Ticket | Objective, dependencies and systems | Acceptance and test | Migration and rollback |
|---|---|---|---|
| **R0 · Contracts first** | No prerequisite. Map protected references in Supabase, Storage, `src/lib/social`, directory, auth, Cron and active callers. Define operator, referee and public roles. | Synthetic fixtures cover a protected post, mixed destinations, external asset, unlinked draft, unverified edition and two actors. Tests reject unsafe reset classifications. | Test artifacts only. No live configuration, schema change, send or reset. Revert test commit. |
| **R1 · Canonical slice** | After R0. Use existing directory server, central Auth and new deployment/project/session operations in isolation. Verify one edition from official evidence. | Activate twice concurrently, one deployment. Reuse one project pair. Two private sessions isolated. Also test non-convention deployment, independent project, two same-year editions and access denial. | Additive baseline in disposable DB. No import. Withhold routes on failure. Never create a second editable production ANE plan. |
| **R2 · Rules in parallel** | Begin evidence gathering alongside R0. Obtain signed rule text, tournament formats, edge cases, session policy and test vectors. Only then implement a pure versioned reducer. | Deterministic replay, special outcomes, response rights, tie, win and reversal tests match approved examples. | Code and fixtures only. Pin rules for commenced play. No automatic scoring without sign-off. |
| **R3 · Match operations** | R1 + R2. Add session entrants, courts, match state, action log and scoped assignments. Build project controls, registration, bracket and advancement. | Two simultaneous sessions. Two writes against one version, duplicate request, conflicting replay, reassignment and downstream correction tests. Exactly one accepted effect per request. | Additive isolated tables and one authorized transaction. Freeze on inconsistency, preserve actions and replay from last acknowledged state. |
| **R4 · Tournament release gate** | R3. Mobile referee PWA, projector display, embedded safe scores, snapshot restoration and optional Realtime invalidation. Rehearse on actual devices. | Run two complete tournaments with network loss, device replacement, offline action, undo and paper reconciliation. Final logs, bracket, scores and public display agree. | Release only the additive slice after separate release approval. Keep one writer, suppress duplicate old entry points. Disable broadcast or revert to paper without deleting results. |
| **R5 · Finish clean operations** | R1. Reuse Alpha8 UI patterns, scheduling, ledger, travel and task helpers. One task API, one template path, one contextual command registry and one summary. | Matrix tests for every workflow including mobile packing, templates, currency, offsets, attendance, explicit closure and review-first AI. Test an empty deployment. | No historical backfill. Keep old operations available until replacements pass. Roll back the unreleased slice independently. |
| **R6 · Public and integration parity** | R0 + R1, before operational switch. Migrate public readers, posts composer, links, review context, media, case content, reminder and lifecycle dependencies to canonical readers. | Synthetic published and private ancestor combinations, permalink and file checks, account recovery, source refresh, mocked sends, timezone, expired leases and receipt reconciliation. One scheduler, no duplicate claims. | Minimal protected reference changes only. Keep older targets if needed for unresolved jobs. Stop the switch on a changed payload or missing receipt. |
| **R7 · Operational cutover** | R4–R6 or defer until after ANE. Requires both approvals, backup and restore gates below. Choose a quiet release window. | Fresh inventory, zero unclassified removals, complete capability sign-off, protected data and delivery manifest reconciliation. | Switch the new application to one writer. Keep old operational tables inaccessible and read-only for an approved recovery window. Revert only with a safe delta plan. |
| **R8 · Physical retirement** | After R7 observation, sign-off and fresh recoverable backup. Recheck dependencies, grants and usage. | No active caller, protected object or new tournament record in removal scope. Clean install and retained-services restore both pass. | Remove only specifically approved obsolete objects, columns, functions, triggers and files. Verify exact diff. Recover affected data into isolation before selective repair. |

**ANE contingency.** If the full switch cannot be rehearsed before the freeze, deploy only the additive project and tournament path after approval. Resolve the edition directly through the directory. Leave the current deployment interface as the sole writer for other operational features until R7. Do not instantiate a parallel editable deployment, copy prep data, add a bidirectional sync or require an early reset. Keep new tournament records outside all reset selections. If tournament gates fail, use the manual procedure.

### Approval, backup and recovery protocol

1. **Approve two decisions explicitly.** First approve this design and delivery order. Separately approve an exact, dated, environment-specific reset manifest. Record project and environment, release revision, authorized actor, maintenance window, tables/columns/functions/triggers, row predicates and expected counts, object paths, links, dependencies, exclusions, holds, recovery window and success thresholds. “Comfortable starting fresh” grants neither execution approval. A changed manifest or unclassified dependency requires fresh review before removal.
2. **Prove recovery before any destructive operation.** Obtain a current, encrypted, access-controlled database restore point or supported backup covering schema, data, policies, grants, functions, triggers, Auth and required configuration. Confirm actual recovery coverage with the host. Independently version and checksum Storage bytes, metadata and permissions. Securely preserve deployment configuration, OAuth callback bindings, Vault and encryption-key recovery references, scheduler definitions and release artifact. Verify access to underlying keys separately. Never commit secrets or backups. A Git bundle only preserves documentation.
3. **Rehearse restore.** Restore into a disconnected environment with egress blocked and schedules, sends, webhooks, push, email, AI, source refresh and OAuth refresh disabled before startup. Compare protected counts, checksums, relationships and sample object reads. Exercise synthetic access and mock-provider tests. Record successful restore identifier, elapsed recovery time, allowed data loss and operator sign-off. Require zero lost protected actions. No successful restore means no destructive action. Take and verify a fresh backup before every later destructive batch.
4. **Rehearse the scope.** Execute the proposed selection in dry-run mode against the isolated restore. Include transitive deletes, nulling, trigger effects and Storage references. Use an allowlist and reject wildcard schema, bucket or project resets, uncontrolled cascades and any protected overlap. Attempting a cutover while a post is being accepted, or a protected asset is shared with an optional draft, must leave that content safe.
5. **Switch safely.** Before execution confirm both approvals still match, capture fresh deltas and fence affected writes briefly. Leave publishing live when isolated from the switch. Where a reference change touches an executing job, wait for safe completion or defer that change. Do not start another dispatcher or miss an approved delivery window. Verify a single writer, source refresh, access controls, old links and protected manifests before and after. Observe the next normal scheduled execution without manufacturing a send.
6. **Abort and recover.** Stop on unexpected rows, asset mismatch, missing acknowledgement, lost access, stale references or divergent scores. Freeze only affected paths. Before new writes, revert to the last compatible build. After writes, preserve deltas and transaction logs and reconcile them before switching back. Restore to isolation and repair selectively. Never rewind provider state or replay jobs, notifications, redeemed grants or match commands from a backup. Preserve the latest real-world receipts. Require reconciliation before resuming uncertain work.

## G · Decisions for review

| Decision | Recommendation | Alternative and consequence |
|---|---|---|
| Operating model | Clean operational baseline in the same Supabase project. | Rebuilding all services would expand credential and publishing risk. Full history conversion adds work with little value. |
| Identity | One deployment per edition and one project link per project/edition. Project activation independent of personal planning. | Requiring a prep for every project would exclude standalone activity. |
| Scope | Retain the complete publishing graph initially. Later allow verified disposable drafts to be selected separately. | Early pruning adds dependency review to the ANE critical path. |
| Release order | Prioritize two reliable sessions. Defer destructive cleanup until after rehearsal and outside the freeze. | A simultaneous migration and launch couples unrelated release risks. |
| Readiness and permissions | Test the grouped formula, explicit closure, scoped operators, publication and audience policy with fresh fixtures. | Exact legacy score matching would preserve conflicting implementations. Confirm waiver, age and display-name policy before enabling each feature. |
| Operational authority | Confirm rule owner, formats, session slots, referee privileges and fallback lead. Approve recovery objectives, hold duration and exact reset manifest separately. | Unknowns stay private or on hold. No approval by implication. |

### First implementation assignment for approval

**R0 — prove the retention boundary and the two-session contract.** Produce a code-only test PR with synthetic fixtures and a read-only dependency inventory specification. Feed it one verified edition, one unverified edition, a project with no deployments, two independent sessions under a single project–edition pair, separate referees, an externally referenced media item, a scheduled job, a receipted job and an ambiguous provider outcome. Assert that no protected dependency is disposable, no test emits a request, unauthorized actors cannot access another session, and the interface can derive all three workspaces from their parent records and a single link. If the target service is still absent, identify pending integration tests explicitly. No production SQL, schema migration, reset, account mutation or provider action in this ticket. In parallel obtain R2 evidence.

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
