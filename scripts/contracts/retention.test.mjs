import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./offline.mjs";
import { classify, validateReview, deliveryDisposition } from "./retention.mjs";
const { loadSocialPublishJob } = await import("@/lib/social/jobs");

const draft = {
  key: "posts/draft", kind: "posts", status: "draft", approved_at: null,
  scheduled_at: null, event_id: null, attempted: false, externalEvidence: false,
};
const scheduled = {
  id: "scheduled", post_id: "mixed", platform: "telegram", status: "scheduled",
  scheduled_at: "2027-01-04T15:30:00Z", platform_caption_override: "Announcement",
  attempt_count: 0, approvalMatches: true, externalEvidence: false,
};
const receipt = { id: "sent", post_id: "mixed", platform: "bluesky", platform_post_id: "receipt", status: "published" };
const uncertain = { id: "timeout", post_id: "mixed", platform: "instagram", status: "failed", attempt_count: 1 };
const jobs = [scheduled, receipt, uncertain];
const edges = [
  ...jobs.map(j => ["posts/mixed", "post_platforms/" + j.id]),
  ["post_platforms/sent", "post_metrics/metric"],
  ["post_platforms/scheduled", "social_provider_connections/owner"],
  ["posts/mixed", "events/issued-link"],
  ["posts/mixed", "post_media/join"], ["post_media/join", "media/hero"],
  ["media/hero", "storage/public-media/hero"], ["media/reuse", "storage/public-media/hero"],
  ["external/issued-url", "storage/next-stop-assets/poster"],
  ["convention_editions/official", "media/hero"],
  ["profiles/operator", "auth/users/operator"], ["cron/tick", "vault/reference"],
];
const inventory = {
  complete: true, edges, nodes: [
    draft, { ...draft, key: "posts/mixed" },
    ...[...new Set(edges.flat())].filter(key => key !== "posts/mixed")
      .map(key => ({ key, kind: key.split("/")[0] })),
  ],
};
test("mixed draft, all destinations, receipts, shared objects and external references stay protected", () => {
  for (const key of [...new Set(edges.flat()), "unclassified"])
    assert.throws(() => validateReview(inventory, [draft.key, key]), /Protected/);
  assert.equal(classify(inventory, draft.key), "review");
  assert.equal(validateReview(inventory, [draft.key]), undefined);
});
test("absence of proof, duplicate keys, new references or incomplete inventory block draft review", () => {
  for (const field of Object.keys(draft)) {
    const row = { ...draft };
    delete row[field];
    assert.equal(classify({ ...inventory, nodes: [row] }, draft.key), "protected", field);
  }
  for (const change of [
    { complete: false }, { nodes: [draft, draft] },
    { edges: [["outside", draft.key]] }, { edges: [[draft.key, "approval"]] },
    ...[{ attempted: true }, { approved_at: "date" }, { externalEvidence: true }, { event_id: "id" }]
      .map(change => ({ nodes: [{ ...draft, ...change }] })),
  ]) assert.equal(classify({ ...inventory, ...change }, draft.key), "protected");
});
test("a receipt outranks queue status, ambiguous results and missing approvals stay on hold", () => {
  assert.deepEqual(jobs.map(deliveryDisposition), ["preserve schedule", "never enqueue", "hold"]);
  assert.equal(deliveryDisposition({ ...scheduled, platform_post_id: "already sent" }), "never enqueue");
  for (const patch of [{ approvalMatches: false }, { attempt_count: 1 }, { externalEvidence: true }, { status: "publishing" }])
    assert.equal(deliveryDisposition({ ...scheduled, ...patch }), "hold");
});
test("actual job loader retains the destination, UTC instant, rendered link, media order and alt text", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(scheduled.scheduled_at) });
  const posts = {
    id: "mixed", title: "Test", master_caption: "Master", include_deployment_link: true,
    events: { slug: "issued-link", start_at: "2027-01-05T00:00Z" },
    post_media: [
      { sort_order: 2, media: { id: "second", alt_text: "Two" } },
      { sort_order: 1, media: { id: "first", alt_text: "One", url: "https://example.invalid/hero" } },
    ],
  };
  fixture.tables.post_platforms = [{ ...scheduled, posts }];
  const job = await loadSocialPublishJob(scheduled.id);
  assert.equal(job.platformId, scheduled.id);
  assert.equal(job.platform, scheduled.platform);
  assert.equal(job.scheduledAt, scheduled.scheduled_at);
  assert.equal(job.caption, "Announcement\n\nTactical Deployment Plan: https://example.invalid/chaos/issued-link");
  assert.deepEqual(job.media, [posts.post_media[1].media, posts.post_media[0].media]);
  posts.events = null;
  assert.notEqual((await loadSocialPublishJob(scheduled.id)).caption, job.caption);
  assert.deepEqual(fixture.writes, []);
});
