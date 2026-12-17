# Operational contracts

Run `npm test` with Node 24. The tests use synthetic rows and intercept network access before loading application modules. The directory reader and publishing job loader run against an in-memory query double. Tournament and inventory contracts are executable specifications. Neither writes a record or enables a route.

## Read-only dependency inventory

Collect only redacted, stable identifiers and evidence flags in an access-controlled snapshot. Record the snapshot time, source coverage, and inbound and outbound edges. Resolve relationships through queries, views, triggers, URLs and object references. Treat incomplete or ambiguous evidence as protected. Do not export tokens, credentials, private content or a runnable queue.

| Source and consumer | Required evidence and edges |
| --- | --- |
| Auth, profiles, account settings, provider connections | User ID → role, preferences, brand assets, subscriptions, connection owner and OAuth/key references. Preserve identities and configuration in place. |
| Convention Directory, public_convention_editions, directory refresh | Series → occurrence key and edition ID → provenance, review status, source approvals, overrides, hotels and assets. Trace existing events and prep consumers. No second personal deployment for a tournament. |
| PostManager, admin posts API, social/jobs, social/deployment-link, Copilot and dispatch | posts → every post_platforms sibling → approval, account, exact UTC schedule, attempts, lease, external IDs, URLs, response, receipt and post_metrics. Resolve event slug and date at the intended send time. Keep issued links and published destinations. |
| post_media, media and Storage | Ordered joins, accessibility text, object bytes, bucket/path, permissions and reuse across posts, public pages, directory, brand and external URLs. Check public-media and next-stop-assets as well as inline links. |
| Supabase Cron and Vault → automation/tick → social-dispatch, reminders and directory | Preserve single scheduler, owner, enabled state, cadence, secret references and existing claims. No Make polling or second runnable dispatcher. |

Set `complete` only after tracing all sources. Aggregate any attempt into `attempted` and any prior approval, receipt, publication, unresolved provider state or outside use into `externalEvidence`. Absence of a field means unknown. Only an isolated never-approved, never-attempted draft can enter review. Review confers no deletion authority. An uncertain delivery stays on hold for provider reconciliation. Retain the whole publishing graph at first cutover.

## R1 integration tests still required

- Verify the existing canonical edition from official evidence. Exercise concurrent activation and unique project/edition links in a disposable database. Confirm no personal deployment or prep write, with two independent private sessions and a standalone project.
- Resolve operators and current referee assignments on the server. Enforce the same scope in the database and transaction. Test direct denied reads, concurrent reassignment, restricted audiences, revocation and mobile reconnect against real handlers. R0 tests the policy without live endpoints.
- Keep production cutover and exact reset scope under separate explicit approvals. Require a recoverable backup including object bytes and a verified isolated restore before any destructive operation.
