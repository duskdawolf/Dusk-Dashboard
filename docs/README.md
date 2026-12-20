# Dusk Dashboard knowledge base

**Current baseline:** Alpha v31.2 — Convention Directory. These pages describe checked-in implementation and SQL. Hosted activation still requires applying the migration, reviewing imported records and configuring official sources; see [release notes](releases/alpha-v31.2.md).

## Start here

| Topic | Document |
| --- | --- |
| Stack, runtime boundaries and source map | [Architecture](architecture.md) |
| Tables, relationships and migration history | [Database / data model](data-model.md) |
| Local development and hosted deployment | [Setup](setup.md) |
| Authorization, public/private data and credentials | [Security](security.md) |
| Version sources and release checks | [Releases](releases.md) |

## Architecture reviews

Phase 0, revision 2 · Clean operational schema and selective retention — [Markdown report](architecture/PHASE-0.md) · [HTML report](architecture/PHASE-0.html)

This public edition records the Alpha v31.2 baseline and proposed roadmap. Download the HTML file to view the interactive contents and rendered diagrams offline.

## Current features

| Topic | Document |
| --- | --- |
| Official Series/Edition directory, review and refresh | [Convention Directory](features/convention-directory.md) |
| Permanent projects, edition links, sessions and scoped referees | [Project operations](features/project-sessions.md) |
| Furry Donk Toss Live rules, replay and R2 verification | [Scoring engine](features/donk-toss-scoring.md) |
| Master Control, independent tournaments, receipts, safe feeds and R3 verification | [Tournament operations](features/donk-toss-operations.md) |
| Arena, referee remote, Live Center, archive, preview and R4 verification | [Live tournament products](features/donk-toss-live.md) |
| R5.1 milestone status, staging evidence, migrations, deployment and rollback | [Deployment readiness](features/donk-toss-deployment.md) |
| R5 release evidence, PRD audit and outstanding gates | [Go/no-go report](features/donk-toss-release.md) |
| Tournament setup, privacy controls and paper recovery | [Operator runbook](features/donk-toss-operator.md) |
| Phone controls, rulings and interruptions | [Referee quick start](features/donk-toss-referee.md) |
| Physical, accessibility and recovery drills | [Venue rehearsal checklist](features/donk-toss-rehearsal.md) |
| Event identity and deployment lifecycle | [Events / Deployments](features/events-deployments.md) |
| Personal planning workspace | [Deployment Ops](features/deployment-ops.md) |
| Scores, state transitions and competing legacy paths | [Readiness and automatic lifecycle](features/readiness-lifecycle.md) |
| Public appearance summaries | [Where to Find Dusk](features/where-to-find-dusk.md) |
| Branded route posters and image generation | [Next Stop](features/next-stop.md) |
| Context, proposals, approval and application | [Chaos Copilot](features/chaos-copilot.md) |
| Providers, Make, automation tick and Supabase Cron | [Social publishing and automation](features/social-automation.md) |
| Reusable assets and event attachments | [Media Library](features/media-library.md) |
| Tactical Deployment Plans and Case Studies | [Public deployment pages](features/public-deployment-pages.md) |

## Product specification

[Alpha v31.2 Convention Directory](product-specs/alpha-v31.2-convention-directory.md) records the implemented requirements and acceptance mapping. Operational scope and remaining source-adapter limitations are in the [feature guide](features/convention-directory.md).

## Reading conventions

- **CURRENT** describes observable code or SQL in the baseline. A feature can still require credentials, migration application or operational activation.
- **Known limitations** record mismatches and incomplete paths found during inspection. They are not automatically fixed by this documentation.
- **PLANNED** describes intended behavior that must not be presented as available today.
- Source links point to the implementing files. Review those files when changing a feature; update its page alongside the change.

The root README, upgrade guides and earlier Alpha setup notes remain historical release material. They include outdated architecture and installation claims. Use this index for the current map, and [setup](setup.md) for the limits of the SQL installation instructions.
