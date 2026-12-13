import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { EmptyState, PageHeader, Panel, PanelHeader } from "../components/ui";

type Network = { id: string; name: string; cidr: string };

export function NetworksPage() {
  const { token } = useAuth();
  const [networks, setNetworks] = useState<Network[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api
      .networks(token)
      .then(setNetworks)
      .catch((e) => setError(String(e)));
  }, [token]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Networks"
        description="Virtual networks attached to Cuttlefish instances during provisioning."
        actions={
          <Link to="/phones/create" className="rounded-md border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">
            Assign in create wizard
          </Link>
        }
      />
      {error && <div className="text-sm text-rose-500">{error}</div>}
      <Panel>
        <PanelHeader title="Available networks" />
        {networks.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-[11px] uppercase tracking-[0.12em] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">CIDR</th>
                  <th className="px-4 py-3 font-medium">ID</th>
                </tr>
              </thead>
              <tbody>
                {networks.map((n) => (
                  <tr key={n.id} className="border-t border-slate-200/70 dark:border-slate-800">
                    <td className="px-4 py-3 font-medium">{n.name}</td>
                    <td className="px-4 py-3 font-mono text-xs">{n.cidr}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{n.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No networks registered"
            body="Register a virtual network on the host (or seed via API) before assigning connectivity to new phones."
            primary={{ to: "/phones/create", label: "Create phone" }}
            secondary={{ to: "/settings", label: "Operator notes" }}
          />
        )}
      </Panel>
    </div>
  );
}
