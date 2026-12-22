import { ImportPendingSelections } from "@/components/deployments/PendingSelections";
import { DashboardNav } from "@/components/DashboardNav";
import { requireDashboardUser } from "@/lib/auth";
import "./dashboard.css";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireDashboardUser();
  return (
    <main className="ops-shell">
      <ImportPendingSelections userId={user.id} />
      <DashboardNav admin={user.role === "admin"} email={user.email} />
      <div className="ops-content">{children}</div>
    </main>
  );
}
