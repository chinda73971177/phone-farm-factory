import { useEffect, useState } from "react";
import { api, HostStats } from "../lib/api";
import { useAuth } from "../lib/auth";

export function MonitoringPage() {
  const { token } = useAuth();
  const [host, setHost] = useState<HostStats | null>(null);

  useEffect(() => {
    if (!token) return;
    const load = () => api.host(token).then(setHost).catch(console.error);
    load();
    const id = window.setInterval(load, 5000);
    return () => window.clearInterval(id);
  }, [token]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-semibold">Monitoring</h1>
        <p className="mt-1 text-slate-500">Live host and phone-farm capacity signals.</p>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Virtualization">
          <Row label="KVM" value={host?.kvm ? "available" : "missing"} />
          <Row label="Cuttlefish" value={host?.cuttlefish ? "available" : "missing"} />
          <Row label="CPUs" value={String(host?.cpus ?? "—")} />
        </Card>
        <Card title="Memory / Disk">
          <Row
            label="RAM free"
            value={host?.mem_available_kb ? `${(host.mem_available_kb / 1024 / 1024).toFixed(1)} Gi` : "—"}
          />
          <Row label="Disk free" value={host?.disk_free_gb != null ? `${host.disk_free_gb} Gi` : "—"} />
          <Row label="Disk total" value={host?.disk_total_gb != null ? `${host.disk_total_gb} Gi` : "—"} />
        </Card>
        <Card title="Phone counts">
          {Object.entries(host?.phone_counts || {}).map(([k, v]) => (
            <Row key={k} label={k} value={String(v)} />
          ))}
          {!host && <div className="text-slate-500">Loading…</div>}
        </Card>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white/70 p-5 dark:border-slate-800 dark:bg-ink-900/60">
      <h2 className="mb-3 font-display text-xl">{title}</h2>
      <div className="space-y-2 text-sm">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-200/60 py-1.5 dark:border-slate-800">
      <span className="text-slate-500">{label}</span>
      <span>{value}</span>
    </div>
  );
}
