# Donk Toss Live · Operator runbook

**Release status lives in the [R5.1 deployment record](donk-toss-deployment.md).** These instructions cover a rehearsal or a separately approved event. Keep any exhibition on synthetic data. Use an approved isolated environment for drills. Assign an operator, room lead, backup supervisor, one official per court and a second person to verify paper records.

## 1 · Prepare the correct session

1. In Mission Control open **Master Control** at `/dashboard/donk-toss`. Verify the permanent Furry Donk Toss project and the exact official directory edition. Stop if the occurrence is missing, ambiguous or unverified. Never create a personal deployment to solve this.
2. If the project is missing on first use, an administrator can choose **Create private Furry Donk Toss project**. This creates only the permanent project. If it already exists, refresh and check its status and your permissions. **Open or activate project link** for the correct edition. Check existing sessions first. Use **New Tournament Deployment** once per approved tournament. ANE’s Tournament and After Dark should share the same link with distinct session IDs. Record each link, session ID, title, timezone, room, court count, age decision, sign-off lead and fallback lead on the event sheet.
3. Number the courts from audience left. Set capacity and rules. Confirm the clock and point target for each stage, especially the final. The schedule form and archive use the official edition timezone with a labeled UTC fallback. Verify local times against the approved schedule before accepting. Keep uncertain audiences pending and private. Never infer age eligibility from the title.
4. Paste one display name per line or enter names individually. Confirm check-in, withdrawals and alias consent separately. Disambiguate duplicates. Nonconsenting entrants appear by seed on shared screens. **Preview bracket** and read back seeds, byes, settings and participant count. Reopen the saved preview after an interruption. **Initialize Tournament** commits this draw. Do not regenerate it to recover a match.
5. Administrators can use **Assign me** on an unassigned court and then **Open remote**. Use **Manage referee** to assign a different official by profile UUID. Confirm the named official can see the intended session and court. Use **Assign ready matches** or place individual matches. Read both contestants and the opener aloud. Only **Start** begins play.

## 2 · Separate the room from the website

- **Room output.** Verify audience control with the room lead first. Sign into a dedicated, physically controlled operator browser. A projector URL grants nothing by itself. Confirm the accepted session, choose **Automatic arena** under **Venue display**, choose the winner hold and **Apply mode**. Open only that projector window on the extended display. Enter fullscreen. Never mirror the desktop or give spectators a logged-in device.
- **Restricted or private session.** Leave the schedule private and broadcast off. Inspect the room output from the back. With an independent signed-out device check the archive, direct session, match and play URLs. If any protected data appears, blank the projector, disable coverage, stop the session and contact the owner. An age prompt alone does not authorize access.
- **Public session.** Require separate public launch approval, an enabled release switch and permanent project publication. Review every session affected before choosing **Edition visibility** → **Publish edition link**. The link is shared across the edition. Enabling it can restore previously approved coverage. Select the intended all-ages session, **Publish schedule**, then **Authorize provisional coverage**. Check scores, bracket and play-by-play in an anonymous browser. Leave every unapproved session private.
- **Withdrawal.** Use **Stop broadcast** for that feed, **Hide schedule** for the schedule and **Off** for venue output. **Hide edition link** affects every linked session, including results. Verify actual disappearance independently. Network loss can delay revocation on a disconnected device. Blank physical output immediately if eligibility changes.

## 3 · Run the bracket

1. Verify all courts from left to right. Compare score, next thrower, revision and time with the official after the first acknowledged round. An idle slot should show bracket context. A stale slot must never be treated as free. Use **Refresh** before consequential changes.
2. Confirm a win and its method. Check advancement, assign the next ready match, verify officials and explicitly choose its opener. For a withdrawal record a forfeit only after confirming the advancing player and entering the reason.
3. When only the grand final remains, start it on its assigned court. Select **Championship focus** and apply. Verify the physical court number and target. Use **Automatic arena** to exit. If an active court could be hidden, return to the ordered arena and investigate.
4. For an incorrect last throw, stop play and have the assigned referee use **Undo** with a reason. Verify turn, score and any retracted advancement. If a later match has started, call a hold and open a supervised review immediately. Signed results stay locked. Never edit SQL or invent offsetting points.

## Supervised review

- **Stop and identify.** Announce a physical hold. Record the session, original match, revision and disputed call. A rejected correction alone does not suspend play. Never treat a rejected command as a saved review. Signed brackets and byes cannot be changed. Escalate them to the owner.
- **Suspend.** In Master Control open **Review match** on the original game. Enter a private reason. Choose **Preview impact** and check each affected match, including the final. Confirm the review hold. Verify active clocks pause, remotes lock, dependent starts stop and unrelated courts continue. A desk reload must retain the review. If the display disagrees, blank it and use paper.
- **Decide.** Hear both officials. Select **Uphold and release** to keep the result, **Correct winner** to award the other entrant a ruling without a score, or **Order supervised replay** to restart from zero. Enter a new private decision reason. Preview again and read back all superseded matches before **Confirm decision**. A changed sequence requires a fresh preview. Do not authorize a reset until the impact is understood.
- **Reconcile.** Check the bracket, winners, court assignments and public views. A ruling or replay preserves prior attempts and invalidates dependent games. Reassign and explicitly start each required replay. Upholding leaves paused clocks paused. The assigned referee resumes with a reason after read-back. Shared holds remain until all relevant reviews close.
- **Separate paper and review.** During an outage use the numbered sheet. Include the reason, affected match numbers, last accepted action and both officials’ initials. Keep adjudication notes private. Resolve paper holds before digital review. Do not enter disputed points, erase history or sign while a dispute is outstanding.

## Production operations

Deployment, private testing, public launch and certification require separate decisions. Use synthetic accounts only in an isolated rehearsal. For a private test, keep the link and schedule private, choose a restricted audience and leave broadcast off even when the site-wide coverage switch is on. Verify anonymous denial independently. Never enable a public link to make a projector work. No electronic competition until two physical rehearsals and event sign-off. Stop for any unexplained exposure, stale authority, duplicate or score discrepancy.

## 4 · Incident and paper recovery

1. Announce the hold. Blank any misleading live display. Note session, court, match, last confirmed revision, score, clock, opener, turn, previous landing and any Farewell mat state. Mark ambiguous inputs pending. If the clock must stop, issue **Pause** while online and confirm it. Paper hold alone does not pause the official clock.
2. On failure of one device, reconcile the last acknowledgement with the desk. Replace the official or revoke and reassign the court to rotate authority. Reopen on a signed-in replacement. Confirm the old device cannot submit. If uncertain, stop electronic entry.
3. **Freeze for paper review** when reachable. During total outage physically isolate the court and all writers until the desk can confirm the freeze. Use numbered sheets, two officials and a separate paper bracket. Record observations, modifiers, time, revisions and corrections in order. Cross out an error once and initial it. Keep earlier lines legible.
4. Reconnect and compare receipts before entry. The supervisor selects **Authorize supervised entry**. A different assigned referee enters only missing throws, one referenced line at a time. Confirm each acknowledgement. The system cannot backdate a live clock. If timing, contested results or a started downstream game prevents faithful recovery, continue on paper and retain the hold for owner review.
5. Compare both officials’ totals, next turn and bracket. Choose **Verify replay and restore** with the sheet reference. Wait for a fresh remote and projector snapshot. Confirm an old queued action cannot apply. Resume only on supervisor clearance. Preserve incident notes without credentials.

## 5 · Close and preserve

Compare every winner, bye, forfeit, score, method, champion and runner-up against the bracket. **Sign reviewed bracket** locks results and turns coverage off. Only after approval use **Release signed results** for eligible public sessions. Verify both archive paths and independent session links. Restricted results stay private. Switch venue output off, sign out shared devices, secure paper sheets and record the owner’s decision. If rollback is needed, disable coverage, stop electronic writes, preserve receipts and restore the last approved app build. Keep schema and results intact.

[Referee card](donk-toss-referee.md) · [Rehearsal checklist](donk-toss-rehearsal.md) · [R4 technical details](donk-toss-live.md)
