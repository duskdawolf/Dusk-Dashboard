# Dashboard and Deployment Ops · P1

The dashboard uses a compact header, mobile tab bar and More sheet. More includes Events, media, brand, case studies, notifications, account controls and sign out. Directory management requires an administrator. The Donk Toss link and edition-specific actions retain their existing permissions.

## Planning a convention

Choose **Find a convention** from Overview, Events or the Directory, or **Add** in Deployment Ops. Search by name, abbreviation, city or year. The finder reads authenticated Directory summaries, including unverified occurrences. Public pages and tournament selectors continue using verified data only.

- **Going** on an eligible official edition opens an existing workspace or creates one private plan. It does not set public route visibility, activate projects, initialize a tournament or schedule a post. Opening a plan leaves its existing settings alone.
- For unverified editions the finder remembers pending choices in the current browser, scoped to the signed-in user. A configured source check uses the existing Directory refresh. The admin lookup can use the existing OpenAI web search integration and may incur normal provider charges. Review the exact occurrence, dates and organizer domain before approving. Source approval trusts that domain for the series and publishes the official Directory facts. Personal planning remains private. If the data is incomplete or inconsistent, keep it pending or use Directory review. No automatic approval of AI output.
- For an event outside the Directory, use **Meetup or other event**. Historical entry stays under **Add past event** in Events.
- The workspace has quick actions for tasks, packing, hotel and costs. Details holds less frequent options. A task or packing row can be checked or reopened. The two record types and current readiness calculation are preserved.

## Implementation and recovery

This version needs the pre-existing Directory, standard planning tables, unique event slug and unique prep event link. No production schema change. A convention activation resolves the edition on the server and looks for an existing event before inserting with a deterministic slug. Concurrent creates resolve the winning row and recheck ownership. The second write uses the existing unique event link. These are two requests. If interrupted, retry Going to finish the workspace without deleting the event. Ambiguous or differently owned events require review. A site rollback can redeploy the previous application without reverting data.

The phone integration check runs with local Docker, Chromium and Playwright using `python scripts/integration/deployment-ops.py`. It creates disposable Auth users, uses a local build and accepts no hosted environment. The SQL in `scripts/fixtures/deployment-ops.sql` is for this fixture only. Never run it in a hosted database.

Before release also run `npm run typecheck`, `npm test`, `npm run test:database` and the existing Donk Toss lifecycle exercise. Use synthetic records for rehearsal. Local browser checks do not certify physical devices or live competition.
