const attendance = ["hosting", "performing", "going", "maybe", "not_going"];

type Appearance = {
  id: string;
  attendance_status: string;
  next_stop_priority: number | null;
  starts_at: string;
  show_in_find_dusk: boolean;
  feature_on_next_stop: boolean;
};

export function compareAppearances(a: Appearance, b: Appearance) {
  return attendance.indexOf(a.attendance_status) - attendance.indexOf(b.attendance_status)
    || (b.next_stop_priority ?? 0) - (a.next_stop_priority ?? 0)
    || Date.parse(a.starts_at) - Date.parse(b.starts_at)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function visibleAppearances<T extends Appearance>(rows: readonly T[]) {
  return rows.filter(row =>
    (row.show_in_find_dusk === true || row.feature_on_next_stop === true) &&
    attendance.includes(row.attendance_status) && row.attendance_status !== "not_going" &&
    Number.isFinite(Date.parse(row.starts_at))
  ).sort(compareAppearances);
}
