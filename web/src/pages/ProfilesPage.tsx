import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, DeviceProfile } from "../lib/api";
import { useAuth } from "../lib/auth";
import { EmptyState, ErrorBanner, PageHeader, Panel, PanelHeader } from "../components/ui";

export function ProfilesPage() {
  const { token } = useAuth();
  const [profiles, setProfiles] = useState<DeviceProfile[]>([]);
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
          <Link to="/phones/create" className="btn-primary">
            Create phone
          </Link>
        }
      />
      {error && <ErrorBanner>{error}</ErrorBanner>}
      <Panel>
        <PanelHeader title="Registered profiles" />
        {profiles.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-[11px] uppercase tracking-[0.12em] text-ink-555">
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
                  <tr key={p.id} className="border-t border-surface-border dark:border-ink-700">
                    <td className="px-4 py-3 font-medium text-ink-900 dark:text-white">{p.name}</td>
                    <td className="px-4 py-3 text-ink-555">{p.cpus}</td>
                    <td className="px-4 py-3 text-ink-555">{p.ram_mb} MiB</td>
                    <td className="px-4 py-3 text-ink-555">{p.disk_gb} GiB</td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-555">{p.id}</td>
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
