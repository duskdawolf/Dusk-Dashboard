import { requireDashboardUser } from "@/lib/auth";
import { ensureProfileRow } from "@/lib/profiles";

export const metadata = { title: "Deployment Ops · Dusk Dashboard" };
export const dynamic = "force-dynamic";

export default async function ConventionOpsPage() {
  const user = await requireDashboardUser();
  await ensureProfileRow(user.id, user.role);
  // The parent layout renders the workspace. Do not run a second, unused
  // personal-data query or synchronize the legacy catalog on every page view.
  return null;
}
