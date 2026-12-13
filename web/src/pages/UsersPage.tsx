import { useAuth } from "../lib/auth";
import { PageHeader, Panel, PanelHeader } from "../components/ui";

export function UsersPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Operator accounts and roles for the Phone Farm control plane."
      />
      <Panel>
        <PanelHeader title="Signed-in operator" />
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="text-[11px] uppercase tracking-[0.12em] text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">ID</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-slate-200/70 dark:border-slate-800">
                <td className="px-4 py-3 font-medium">{user?.name || "—"}</td>
                <td className="px-4 py-3">{user?.email || "—"}</td>
                <td className="px-4 py-3 capitalize">{user?.role || "—"}</td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500">{user?.id || "—"}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-200/70 px-4 py-4 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Multi-user invite and role management will extend this view. Rotate the bootstrap admin password before any
          public exposure — see Settings.
        </div>
      </Panel>
    </div>
  );
}
