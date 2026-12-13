import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { EmptyState, PageHeader, Panel, PanelHeader } from "../components/ui";

type Profile = { id: string; name: string; cpus: number; ram_mb: number; disk_gb: number };

export function ProfilesPage() {
  const { token } = useAuth();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api
      .profiles(token)
      .then(setProfiles)
      .catch((e) => setError(String(e)));
  }, [token]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Device Profiles"
        description="Reusable hardware templates applied when creating virtual phones."
        actions={
          <Link to="/phones/create" className="rounded-md bg-accent-500 px-4 py-2 text-sm font-medium text-white hover:bg-accent-600">
            Create phone
          </Link>
        }
      />
      {error && <div className="text-sm text-rose-500">{error}</div>}
      <Panel>
        <PanelHeader title="Registered profiles" />
        {profiles.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-[11px] uppercase tracking-[0.12em] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">vCPU</th>
                  <th className="px-4 py-3 font-medium">RAM</th>
                  <th className="px-4 py-3 font-medium">Disk</th>
                  <th className="px-4 py-3 font-medium">ID</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((p) => (
                  <tr key={p.id} className="border-t border-slate-200/70 dark:border-slate-800">
                    <td className="px-4 py-3 font-medium">{p.name}</td>
                    <td className="px-4 py-3">{p.cpus}</td>
                    <td className="px-4 py-3">{p.ram_mb} MiB</td>
                    <td className="px-4 py-3">{p.disk_gb} GiB</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No device profiles"
            body="Profiles are seeded by the API. Once available, select one in the create-phone wizard to size CPU, RAM, and disk."
            primary={{ to: "/phones/create", label: "Open create wizard" }}
          />
        )}
      </Panel>
    </div>
  );
}
