import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, HostStats } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ErrorBanner, Metric, PageHeader, Panel, PanelHeader } from "../components/ui";

export function MonitoringPage() {
  const { token } = useAuth();
  const [host, setHost] = useState<HostStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  useEffect(() => {
    if (!token) return;
    const load = () =>
      api
        .host(token)
        .then((h) => {
          setHost(h);
          setUpdatedAt(new Date());
          setError(null);
        })
        .catch((e) => setError(String(e)));
    load();
    const id = window.setInterval(load, 5000);
    return () => window.clearInterval(id);
  }, [token]);

  const memTotal = host?.mem_total_kb ? host.mem_total_kb / 1024 / 1024 : null;
  const memAvail = host?.mem_available_kb ? host.mem_available_kb / 1024 / 1024 : null;
  const memUsedPct =
    memTotal != null && memAvail != null && memTotal > 0 ? Math.round(((memTotal - memAvail) / memTotal) * 100) : null;
  const diskUsedPct =
    host?.disk_total_gb != null && host?.disk_free_gb != null && host.disk_total_gb > 0
      ? Math.round(((host.disk_total_gb - host.disk_free_gb) / host.disk_total_gb) * 100)
      : null;

  const counts = Object.entries(host?.phone_counts || {});

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitoring"
        description="Live host and phone-farm capacity signals. Refreshes every 5 seconds."
        actions={
          <span className="text-xs text-ink-555">
            {updatedAt ? `Updated ${updatedAt.toLocaleTimeString()}` : "Waiting…"}
          </span>
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <Panel className="grid sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="KVM" value={host ? (host.kvm ? "Available" : "Missing") : "…"} ok={host ? host.kvm : null} />
        <Metric
          label="Cuttlefish"
          value={host ? (host.cuttlefish ? "Available" : "Missing") : "…"}
          ok={host ? host.cuttlefish : null}
        />
        <Metric label="CPUs" value={host?.cpus ?? "…"} />
        <Metric
          label="RAM free"
          value={memAvail != null ? `${memAvail.toFixed(1)} Gi` : "—"}
          hint={memTotal != null ? `${memTotal.toFixed(1)} Gi total` : undefined}
        />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Capacity" />
          <div className="space-y-5 px-4 py-5">
            <UsageBar
              label="Memory"
              percent={memUsedPct}
              detail={
                memAvail != null && memTotal != null
                  ? `${memAvail.toFixed(1)} Gi free of ${memTotal.toFixed(1)} Gi`
                  : "Waiting for host stats"
              }
            />
            <UsageBar
              label="Disk"
              percent={diskUsedPct}
              detail={
                host?.disk_free_gb != null && host?.disk_total_gb != null
                  ? `${host.disk_free_gb} Gi free of ${host.disk_total_gb} Gi`
                  : "Waiting for host stats"
              }
            />
            <p className="text-xs text-ink-555">
              Compact phones typically need 4+ host vCPU and 8+ GiB RAM. Check{" "}
              <Link to="/settings" className="text-accent-500 hover:underline">
                Settings
              </Link>{" "}
              for operator guidance.
            </p>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="Phone counts"
            action={
              <Link to="/phones" className="text-sm text-accent-500 hover:underline">
                Inventory
              </Link>
            }
          />
          <div className="px-4 py-3">
            {counts.length ? (
              <div className="space-y-1 text-sm">
                {counts.map(([k, v]) => (
                  <div
                    key={k}
                    className="flex justify-between gap-4 border-b border-surface-border py-2.5 last:border-b-0 dark:border-ink-700"
                  >
                    <span className="capitalize text-ink-555">{k}</span>
                    <span className="font-display text-lg font-semibold text-ink-900 dark:text-white">{v}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-6 text-sm text-ink-555">
                {host ? "No phones reported yet. Create a phone to populate counts." : "Loading…"}
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function UsageBar({ label, percent, detail }: { label: string; percent: number | null; detail: string }) {
  const pct = percent ?? 0;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold text-ink-900 dark:text-white">{label}</span>
        <span className="text-ink-555">{percent != null ? `${percent}% used` : "—"}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-200/90 dark:bg-ink-800">
        <div
          className={`h-full rounded-full transition-all ${pct >= 90 ? "bg-danger-500" : pct >= 75 ? "bg-amber-500" : "bg-brand-500"}`}
          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
        />
      </div>
      <div className="mt-1.5 text-xs text-ink-555">{detail}</div>
    </div>
  );
}
