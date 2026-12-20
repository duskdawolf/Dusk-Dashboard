# R1 · Project deployments and sessions

The [additive migration](../../supabase/migrations/20261218_project_sessions.sql) and
[project operations](../../src/lib/projects/operations.ts) implement the
[Revision 2](../architecture/PHASE-0.md) tournament path. This is the server and
database foundation. Scoring, match controls and public page modules follow separately.

## Ownership

- A permanent `projects` row can stand alone. Its slug is unique.
- `project_deployments` joins a project directly to one existing official
  `convention_editions` row. Activation locks the parents and upserts by the pair.
  A retry returns the same ID and preserves publication. Deactivation sets the link
  private and retains sessions. Reactivation keeps it private.
- A session belongs to either the link or a standalone project. Its parent is
  immutable through the API. No second edition, prep, personal plan or schedule
  entry is created. Existing personal operations remain the sole personal writer.
- `session_referees` records the current assignment by session and court label.
  Court labels are local to a session. R1 grants assignment reads only. Match
  transactions must recheck the current assignment before accepting any score.

## Server interface

[GET /api/admin/projects](../../src/app/api/admin/projects/route.ts) lists projects.
Pass exactly one of `projectId`, `editionId` or `linkId` for a workspace. Project and
edition entry points return the same link IDs and embedded sessions. Project-only
sessions are returned separately. No generated workspace rows or synchronizer.

POST accepts one strict [command](../../src/lib/projects/operations.ts) per request.

| Command | Required input |
| --- | --- |
| `createProject` | `name`, `slug` and optional `summary`. Starts unpublished. |
| `activate` | `projectId`, `editionId`. Requires an active project and a verified, scheduled edition with a start date. |
| `deactivate`, `setVisibility`, `assignOperator` | `linkId`, plus `visibility` or nullable `operatorId` for the corresponding action. |
| `createSession` | One `owner` containing either `linkId` or `projectId`, plus `session` with at least a title. |
| `replaceSession` | `sessionId` and full `session` object. Omitted optional fields revert to private draft defaults. |
| `assignReferee`, `revokeReferee` | `sessionId`, `court`, `refereeId`. Revocation matches the named referee to avoid revoking a replacement. |

The dashboard gate runs first. Queries use the signed-in Supabase client. Database
policies require a matching profile role even for email-configured administrators.
Admins manage links and assignments. Editors may manage sessions only for active
links assigned to them. The [referee endpoint](../../src/app/api/projects/referee-sessions/route.ts)
uses Supabase Auth and the caller-filtered `my_referee_sessions` view. An assigned
referee can read their own accepted, scheduled session without dashboard access.

`public_project_sessions` exposes a limited schedule projection. Discovery requires
a published active project, a public active link with an eligible edition when
applicable, and a public, accepted, timed session explicitly marked for all ages.
Restricted, pending and unlisted sessions stay out of discovery. No audience or
time is inferred from a title.

## Verification and release

Use Node 24 and a local Docker engine with `postgres:17-alpine` already installed.
Run `npm ci`, `npm test`, `npm run test:database` and `npm run typecheck`.
The database suite starts a private, network-disabled PostgreSQL 17 container with
temporary storage. It loads a minimal prerequisite fixture, the existing project
definition and read policies, the directory migration and R1. It supplies test JWT
claims to local Auth helper functions and proves overlapping activation using
PostgreSQL blocking information. SDK request tests run offline separately.

[ANE's official site](https://www.anthronewengland.com/) lists January 14–17, 2027
in Boston and the Sleepytime theme. The test reviews an existing fixture edition in
place using those date-only facts. Session times and assignments are synthetic.
Before any release, verify the existing directory occurrence and source approval
through the directory workflow. Never seed an additional personal deployment.

The migration requires the base projects and profiles policies, Supabase Auth and
the Convention Directory migration. Apply once per isolated database. Check grants,
real sign-in and PostgREST routing in staging before release. On failure withhold
the routes or revert the application change. Preserve recorded rows and investigate
before a forward fix. No production migration, reset or cutover is part of this test.
