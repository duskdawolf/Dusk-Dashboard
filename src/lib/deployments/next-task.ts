type Task = {
  id: string;
  title: string;
  status: string;
  parent_task_id: string | null;
  required: boolean | null;
  due_at: string | null;
  sort_order: number | null;
};

// Use the same priorities in the workspace and dashboard. Parents summarize
// their children and are never shortcuts for completing a whole checklist.
export function nextTask<T extends Task>(tasks: T[], now = Date.now()) {
  const parents = new Set(tasks.map((t) => t.parent_task_id));
  const due = (t: Task) =>
    t.due_at && Number.isFinite(Date.parse(t.due_at))
      ? Date.parse(t.due_at)
      : Infinity;
  return (
    tasks
      .filter(
        (t) =>
          !parents.has(t.id) &&
          ["todo", "doing", "scheduled"].includes(t.status),
      )
      .sort(
        (a, b) =>
          Number(due(b) < now) - Number(due(a) < now) ||
          Number(!!b.required) - Number(!!a.required) ||
          due(a) - due(b) ||
          Number(b.status === "doing") - Number(a.status === "doing") ||
          (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
          a.id.localeCompare(b.id),
      )[0] ?? null
  );
}
