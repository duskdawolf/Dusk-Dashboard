# Donk Toss Live · Operator runbook

**Release status lives in the [R5 decision record](donk-toss-release.md).** These instructions cover a rehearsal or a separately approved event. Keep any exhibition on synthetic data. Use an approved isolated environment for drills. Assign an operator, room lead, backup supervisor, one official per court and a second person to verify paper records.

## 1 · Prepare the correct session

1. In Mission Control open **Master Control** at `/dashboard/donk-toss`. Verify the permanent Furry Donk Toss project and the exact official directory edition. Stop if the occurrence is missing, ambiguous or unverified. Never create a personal deployment to solve this.
2. **Open or activate project link**. Check existing sessions first. Use **New Tournament Deployment** once per approved tournament. ANE’s Tournament and After Dark should share the same link with distinct session IDs. Record each link, session ID, title, timezone, room, court count, age decision, sign-off lead and fallback lead on the event sheet.
3. Set the physical order from audience left, capacity and rules. Confirm the clock and point target for each stage, especially the final. The schedule form uses the browser timezone. Verify local times against the approved schedule before accepting. Keep uncertain audiences pending and private. Never infer age eligibility from the title.
4. Paste one display name per line or enter names individually. Confirm check-in, withdrawals and alias consent separately. Disambiguate duplicates. Nonconsenting entrants appear by seed on shared screens. **Preview bracket** and read back seeds, byes, settings and participant count. Reopen the saved preview after an interruption. **Initialize Tournament** commits this draw. Do not regenerate it to recover a match.
5. Use the existing profile UUID to **Assign referee** for each court. Confirm the named official can see the intended session and court. Use **Assign ready matches** or place individual matches. Read both contestants and the opener aloud. Only **Start** begins play.

## 2 · Separate the room from the website

- **Room output.** Verify audience control with the room lead first. Sign into a dedicated, physically controlled operator browser. A projector URL grants nothing by itself. Confirm the accepted session, choose **Automatic arena** under **Venue display**, choose the winner hold and **Apply mode**. Open only that projector window on the extended display. Enter fullscreen. Never mirror the desktop or give spectators a logged-in device.
- **Restricted or private session.** Leave the schedule private and broadcast off. Inspect the room output from the back. With an independent signed-out device check the archive, direct session, match and play URLs. If any protected data appears, blank the projector, disable coverage, stop the session and contact the owner. An age prompt alone does not authorize access.
- **Public session.** Only with explicit owner approval, verify permanent project publication. Review every session affected before **Publish edition link**. The link is shared across the edition. Enabling it can restore previously approved coverage. Select the intended all-ages session, **Publish schedule**, then **Authorize provisional coverage**. Check scores, bracket and play-by-play in an anonymous browser. Leave every unapproved session private.
- **Withdrawal.** Use **Stop broadcast** for that feed, **Hide schedule** for the schedule and **Off** for venue output. **Hide edition link** affects every linked session, including results. Verify actual disappearance independently. Network loss can delay revocation on a disconnected device. Blank physical output immediately if eligibility changes.

## 3 · Run the bracket

1. Verify all courts from left to right. Compare score, next thrower, revision and time with the official after the first acknowledged round. An idle slot should show bracket context. A stale slot must never be treated as free. Use **Refresh** before consequential changes.
2. Confirm a win and its method. Check advancement, assign the next ready match, verify officials and explicitly choose its opener. For a withdrawal record a forfeit only after confirming the advancing player and entering the reason.
3. When only the grand final remains, start it on its assigned court. Select **Championship focus** and apply. Verify the physical court number and target. Use **Automatic arena** to exit. If an active court could be hidden, return to the ordered arena and investigate.
4. For an incorrect last throw, stop play and have the assigned referee use **Undo** with a reason. Verify turn, score and any retracted advancement. A started downstream match blocks the correction. Freeze the affected active court and stop further advancement manually. Escalate signed or disputed history. Never edit SQL or invent offsetting points.

## 4 · Incident and paper recovery

1. Announce the hold. Blank any misleading live display. Note session, court, match, last confirmed revision, score, clock, opener, turn, previous landing and any Farewell mat state. Mark ambiguous inputs pending. If the clock must stop, issue **Pause** while online and confirm it. Paper hold alone does not pause the official clock.
2. On failure of one device, reconcile the last acknowledgement with the desk. Replace the official or revoke and reassign the court to rotate authority. Reopen on a signed-in replacement. Confirm the old device cannot submit. If uncertain, stop electronic entry.
3. **Freeze for paper review** when reachable. During total outage physically isolate the court and all writers until the desk can confirm the freeze. Use numbered sheets, two officials and a separate paper bracket. Record observations, modifiers, time, revisions and corrections in order. Cross out an error once and initial it. Keep earlier lines legible.
4. Reconnect and compare receipts before entry. The supervisor selects **Authorize supervised entry**. A different assigned referee enters only missing throws, one referenced line at a time. Confirm each acknowledgement. The system cannot backdate a live clock. If timing, contested results or a started downstream game prevents faithful recovery, continue on paper and retain the hold for owner review.
5. Compare both officials’ totals, next turn and bracket. Choose **Verify replay and restore** with the sheet reference. Wait for a fresh remote and projector snapshot. Confirm an old queued action cannot apply. Resume only on supervisor clearance. Preserve incident notes without credentials.

## 5 · Close and preserve

Compare every winner, bye, forfeit, score, method, champion and runner-up against the bracket. **Sign reviewed bracket** locks results and turns coverage off. Only after approval use **Release signed results** for eligible public sessions. Verify both archive paths and independent session links. Restricted results stay private. Switch venue output off, sign out shared devices, secure paper sheets and record the owner’s decision. If rollback is needed, disable coverage, stop electronic writes, preserve receipts and restore the last approved app build. Keep schema and results intact.

[Referee card](donk-toss-referee.md) · [Rehearsal checklist](donk-toss-rehearsal.md) · [R4 technical details](donk-toss-live.md)
