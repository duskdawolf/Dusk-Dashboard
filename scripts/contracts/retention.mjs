// Read-only, redacted inventory contract. An edge includes both inbound and
// outbound references (FK, embedded URL, object reuse or application lookup).
// Only an isolated draft with explicit negative evidence can reach review.
export function classify(inventory, key) {
  const nodes = inventory.nodes.filter(row => row.key === key);
  if (!key || inventory.complete !== true || nodes.length !== 1) return "protected";
  const [row] = nodes;
  if (row.kind !== "posts" || row.status !== "draft" ||
      row.approved_at !== null || row.scheduled_at !== null || row.event_id !== null ||
      row.attempted !== false || row.externalEvidence !== false ||
      inventory.edges.some(([a, b]) => a === key || b === key)) return "protected";
  return "review";
}

export function validateReview(inventory, proposed) {
  for (const key of proposed)
    if (classify(inventory, key) !== "review") throw new Error("Protected dependency " + key);
}

export function deliveryDisposition(job) {
  if (job.platform_post_id || job.published_at || job.post_url || job.status === "published")
    return "never enqueue";
  if (job.attempt_count === 0 && job.status === "scheduled" && job.scheduled_at &&
      job.approvalMatches === true && job.externalEvidence === false) return "preserve schedule";
  return "hold";
}
