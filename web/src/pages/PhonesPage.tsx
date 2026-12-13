import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, Phone } from "../lib/api";
import { useAuth } from "../lib/auth";

export function PhonesPage() {
  const { token } = useAuth();
  const [phones, setPhones] = useState<Phone[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function refresh() {
    if (!token) return;
    setPhones(await api.phones(token));
  }

  useEffect(() => {
    refresh().catch(console.error);
  }, [token]);

  async function act(id: string, action: "start" | "stop" | "delete") {
    if (!token) return;
    setBusyId(id);
    try {
      if (action === "start") await api.startPhone(token, id);
      if (action === "stop") await api.stopPhone(token, id);
      if (action === "delete") await api.deletePhone(token, id);
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold">Virtual Phones</h1>
          <p className="mt-1 text-slate-500">Lifecycle management for Cuttlefish instances.</p>
        </div>
        <Link className="rounded-md bg-accent-500 px-4 py-2 text-white" to="/phones/create">
          Create
        </Link>
      </header>
      <div className="space-y-3">
        {phones.map((p) => (
          <div
            key={p.id}
            className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white/70 p-4 dark:border-slate-800 dark:bg-ink-900/60 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div className="font-medium">{p.name}</div>
              <div className="text-sm text-slate-500">
                {p.status} · {p.cpus} vCPU · {p.ram_mb} MiB · {p.disk_gb} GiB
              </div>
              {p.error && <div className="mt-1 text-sm text-red-500">{p.error}</div>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Link className="rounded-md border px-3 py-1.5 text-sm dark:border-slate-700" to={`/phones/${p.id}/console`}>
                Console
              </Link>
              <button className="rounded-md border px-3 py-1.5 text-sm dark:border-slate-700" disabled={busyId === p.id} onClick={() => act(p.id, "start")}>
                Start
              </button>
              <button className="rounded-md border px-3 py-1.5 text-sm dark:border-slate-700" disabled={busyId === p.id} onClick={() => act(p.id, "stop")}>
                Stop
              </button>
              <button className="rounded-md border border-red-300 px-3 py-1.5 text-sm text-red-600" disabled={busyId === p.id} onClick={() => act(p.id, "delete")}>
                Delete
              </button>
            </div>
          </div>
        ))}
        {!phones.length && <div className="text-slate-500">No virtual phones yet.</div>}
      </div>
    </div>
  );
}
