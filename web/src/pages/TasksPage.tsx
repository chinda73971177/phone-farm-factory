import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

export function TasksPage() {
  const { token } = useAuth();
  const [tasks, setTasks] = useState<Array<{ id: string; type: string; status: string; message: string; phone_id?: string }>>([]);

  useEffect(() => {
    if (!token) return;
    const load = () => api.tasks(token).then(setTasks).catch(console.error);
    load();
    const id = window.setInterval(load, 4000);
    return () => window.clearInterval(id);
  }, [token]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-semibold">Tasks</h1>
        <p className="mt-1 text-slate-500">Provisioning and lifecycle job status.</p>
      </header>
      <div className="space-y-2">
        {tasks.map((t) => (
          <div key={t.id} className="rounded-xl border border-slate-200/80 bg-white/70 px-4 py-3 dark:border-slate-800 dark:bg-ink-900/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-medium">
                {t.type} · {t.status}
              </div>
              <div className="text-xs text-slate-500">{t.id}</div>
            </div>
            <div className="text-sm text-slate-500">{t.message}</div>
            {t.phone_id && <div className="text-xs text-slate-400">phone: {t.phone_id}</div>}
          </div>
        ))}
        {!tasks.length && <div className="text-slate-500">No tasks yet.</div>}
      </div>
    </div>
  );
}
