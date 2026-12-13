import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, HostStats, Phone } from "../lib/api";
import { useAuth } from "../lib/auth";
import { EmptyState, Metric, PageHeader, Panel, PanelHeader, StatusBadge } from "../components/ui";

export function OverviewPage() {
  const { token } = useAuth();
  const [host, setHost] = useState<HostStats | null>(null);
  const [phones, setPhones] = useState<Phone[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    Promise.all([api.host(token), api.phones(token)])
      .then(([h, p]) => {
        setHost(h);
        setPhones(p);
      })
      .catch((e) => setError(String(e)));
  }, [token]);

  const memGi = host?.mem_total_kb ? (host.mem_total_kb / 1024 / 1024).toFixed(1) : "—";
  const memAvail = host?.mem_available_kb ? (host.mem_available_kb / 1024 / 1024).toFixed(1) : "—";
  const running = phones.filter((p) => p.status.toLowerCase() === "running").length;
  const totalPhones = phones.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Host readiness and virtual phone inventory for this farm."
        actions={
          <>
            <Link to="/images" className="rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700">
              Images
            </Link>
            <Link to="/phones/create" className="rounded-md bg-accent-500 px-4 py-2 text-sm font-medium text-white hover:bg-accent-600">
              Create phone
            </Link>
          </>
        }
      />

      {error && <div className="text-sm text-rose-500">{error}</div>}

      <Panel className="grid sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="KVM" value={host ? (host.kvm ? "Ready" : "Missing") : "…"} ok={host ? host.kvm : null} />
        <Metric
          label="Cuttlefish"
          value={host ? (host.cuttlefish ? "Ready" : "Not installed") : "…"}
          ok={host ? host.cuttlefish : null}
        />
        <Metric label="Host CPUs" value={host?.cpus ?? "…"} hint={host?.disk_free_gb != null ? `${host.disk_free_gb} Gi disk free` : undefined} />
        <Metric label="RAM free" value={`${memAvail} Gi`} hint={`of ${memGi} Gi total`} />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <Panel>
          <PanelHeader
            title="Recent phones"
            action={
              <Link to="/phones" className="text-sm text-accent-600 hover:underline">
                View all
              </Link>
            }
          />
          {phones.length ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-[0.12em] text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">CPU</th>
                    <th className="px-4 py-3 font-medium">RAM</th>
                  </tr>
                </thead>
                <tbody>
                  {phones.slice(0, 8).map((p) => (
                    <tr key={p.id} className="border-t border-slate-200/70 dark:border-slate-800">
                      <td className="px-4 py-3">
                        <Link to={`/phones/${p.id}/console`} className="font-medium text-accent-600 hover:underline">
                          {p.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="px-4 py-3">{p.cpus}</td>
                      <td className="px-4 py-3">{p.ram_mb} MiB</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="No phones yet"
              body="Register an Android image on the host, then create a virtual phone. The engine will enqueue a provisioning task."
              primary={{ to: "/images", label: "Register image guidance" }}
              secondary={{ to: "/phones/create", label: "Create phone" }}
            />
          )}
        </Panel>

        <Panel>
          <PanelHeader title="Farm snapshot" />
          <div className="space-y-3 px-4 py-4 text-sm">
            <div className="flex justify-between gap-3 border-b border-slate-200/60 py-2 dark:border-slate-800">
              <span className="text-slate-500">Phones</span>
              <span className="font-medium">{totalPhones}</span>
            </div>
            <div className="flex justify-between gap-3 border-b border-slate-200/60 py-2 dark:border-slate-800">
              <span className="text-slate-500">Running</span>
              <span className="font-medium">{running}</span>
            </div>
            {Object.entries(host?.phone_counts || {}).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-slate-200/60 py-2 last:border-b-0 dark:border-slate-800">
                <span className="capitalize text-slate-500">{k}</span>
                <span className="font-medium">{v}</span>
              </div>
            ))}
            {!host && <div className="text-slate-500">Loading host stats…</div>}
            <Link to="/monitoring" className="inline-block pt-1 text-accent-600 hover:underline">
              Open monitoring
            </Link>
          </div>
        </Panel>
      </div>
    </div>
  );
}
