# Dashboard and Deployment Ops

The dashboard uses a compact header, mobile tab bar and More sheet. More includes Events, media, brand, case studies, notifications, account controls and sign out. Directory management requires an administrator. The Donk Toss link and edition-specific actions retain their existing permissions.

## Planning a convention

Choose **Find a convention** from Overview, Events or the Directory, or **Add** in Deployment Ops. Search by name, abbreviation, city or year. The finder reads authenticated Directory summaries, including unverified occurrences. Public pages and tournament selectors continue using verified data only.

- **Going** on an eligible official edition opens an existing workspace or creates one private plan. It does not set public route visibility, activate projects, initialize a tournament or schedule a post. Opening a plan leaves its existing settings alone.
- For unverified editions the finder syncs pending choices to the signed-in account. A missing-year search is saved separately from a known edition. Reopen the finder to see changes made on another device. A configured source check uses the existing Directory refresh. The admin lookup can use the existing OpenAI web search integration and may incur normal provider charges. Review the exact occurrence, dates and organizer domain before approving. Source approval trusts that domain for the series and publishes the official Directory facts. Personal planning remains private. If the data is incomplete or inconsistent, keep it pending or use Directory review. No automatic approval of AI output.
- For an event outside the Directory, use **Meetup or other event**. Historical entry stays under **Add past event** in Events.
- The workspace has quick actions for tasks, packing, hotel and costs. Details holds less frequent options. A task or packing row can be checked or reopened. The two record types and current readiness calculation are preserved.

## Daily shortcuts

- Overview and the Ops picker use [the same ordering](../../src/lib/deployments/plan-facts.ts). Current plans take priority, starting with the most recently started. Then come upcoming plans in chronological order. Closed, canceled and undated plans remain accessible in the picker. Explicit plan links take precedence.
- From **Next deployment**, tap **Task**, **Pack** or **Cost**. The [same editor](../../src/components/deployments/QuickEntry.tsx) opens with the deployment name and keeps you on Overview after saving. A cost still defaults to budgeted. Change its status under Details for a paid expense. The workspace also offers official hotel selection.
- In Deployment Ops, **Travel & badge** and **My schedule** jump to and expand the corresponding section. **Venue map** and **Con schedule** appear when the Directory has a usable location and schedule link respectively. **Hotel map** uses the saved private hotel address. Map searches open Apple Maps only when tapped.
- In travel, hotel or badge details, open **Confirmation** to reveal and copy a saved code. The code stays in the signed-in workspace and goes to the device clipboard only when you tap **Copy**. If clipboard permission is denied, select the code instead.

- **Add another** saves the current task, packing item or expense in the same workspace, then clears the form for the next entry. **Add** saves and closes. Hide completed tasks and packing to see what remains. These controls leave hierarchies and readiness weights intact.
- **Draft post** opens the existing Social Ops editor with the deployment selected. No content, approval or job is created by the link. **View public page** opens the existing published deployment.
- The dashboard, Deployment Ops picker and Events list [read verified dates and locations](../../src/lib/deployments/plan-facts.ts) through the edition foreign key. A Directory correction takes effect on the next read. Date-only editions run through the final local day. The deployment owns its custom title. Unverified and independent events retain their own facts.
- An authorized operator can open any saved [Donk Toss session](donk-toss-operations.md) directly under its edition. The same session IDs work from the global Donk Toss menu. No personal deployment is required to use that menu.

These shortcuts need no new database migration. Reverting the application leaves saved records in place.

## Next deployment and event forms

Overview shows the next current or upcoming plan using the linked verified edition. The countdown respects the local convention day. The card and deployment workspace share one task ranking. Overdue work comes first, followed by required work, earliest due date, in-progress status, sort order and ID. Completed, skipped and parent tasks are excluded. **Done** uses the existing owner-checked task update and refreshes Overview. Readiness weights, Next Stop ordering and automation are unchanged.

New manual events and past events share a form. For a past convention use the edition picker. Its server lookup supplies name, dates, location and theme. Only use **Advanced** in the plan editor to change an edition or override the personal title. Saving a personal edit alone leaves the linked dates and venue intact. The past-event workflow still creates a public event, as indicated above its submit button.

## Release order and rollback

1. Verify the target project, existing Auth and Convention Directory and a current backup. Apply [the additive transaction](../../supabase/migrations/20261222_pending_editions.sql) once before releasing the application. It creates one server-only relation with RLS, references to Auth and Directory rows and a unique per-account selection. No triggers, backfill, new secrets or scheduled work.
2. Verify the grants with the assertion in the [isolated browser test](../../scripts/integration/deployment-ops.py). Anonymous and authenticated roles have no direct access. Only the server route after planner authorization uses the service role. Signed-out requests must return 401.
3. Release the app. On each existing device, visiting the signed-in dashboard imports its account-specific local pending IDs. Only acknowledged imports clear the old key. A cancellation stays recorded so a stale import cannot undo it. Pending choices never publish a record or start a tournament. Check a pending item across two browser sessions, then cancel it. Verify the public edition signed out and check the dashboard on a physical phone.
4. For rollback, redeploy the prior app and retain the table. The old finder cannot see account-only selections. Restoring the new app brings them back and imports any new local choices. No SQL reversal or publication replay is needed.

## Implementation and recovery

This version needs the pre-existing Directory, standard planning tables, unique event slug and unique prep event link. A convention activation resolves the edition on the server and looks for an existing event before inserting with a deterministic slug. Concurrent creates resolve the winning row and recheck ownership. The second write uses the existing unique event link. These are two requests. If interrupted, retry Going to finish the workspace without deleting the event. Ambiguous or differently owned events require review. A site rollback can redeploy the previous application without reverting data.

The phone integration check runs with local Docker, Chromium and Playwright using `python scripts/integration/deployment-ops.py`. It creates disposable Auth users, uses a local build and accepts no hosted environment. The SQL in `scripts/fixtures/deployment-ops.sql` is for this fixture only. Never run it in a hosted database.

Before release also run `npm run typecheck`, `npm test`, `npm run test:database` and the existing Donk Toss lifecycle exercise. Use synthetic records for rehearsal. Local browser checks do not certify physical devices or live competition.
