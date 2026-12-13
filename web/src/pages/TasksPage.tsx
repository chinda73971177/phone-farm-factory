import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, Task } from "../lib/api";
import { useAuth } from "../lib/auth";
import { EmptyState, ErrorBanner, PageHeader, Panel, PanelHeader, StatusBadge } from "../components/ui";

const POLL_MS = 4000;

export function TasksPage() {
  const { token } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    const load = () =>
      api
        .tasks(token)
        .then((list) => {
          setTasks(list);
          setError(null);
        })
        .catch((err) => setError(err instanceof Error ? err.message : "Failed to load tasks"))
        .finally(() => setLoading(false));
    load();
    const id = window.setInterval(load, POLL_MS);
    return () => window.clearInterval(id);
  }, [token]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tasks"
        description="Provisioning and lifecycle jobs. Auto-refreshes every few seconds."
        actions={
          <Link to="/phones/create" className="btn-primary">
            Create phone
          </Link>
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <Panel>
        <PanelHeader title={loading && !tasks.length ? "Loading…" : `Queue (${tasks.length})`} />
        {tasks.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-[11px] uppercase tracking-[0.12em] text-ink-555">
                <tr>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Message</th>
                  <th className="px-4 py-3 font-medium">Phone</th>
                  <th className="px-4 py-3 font-medium">ID</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.id} className="border-t border-surface-border dark:border-ink-700">
                    <td className="px-4 py-3 font-medium capitalize text-ink-900 dark:text-white">{t.type.replace(/_/g, " ")}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="max-w-md px-4 py-3 text-ink-555 dark:text-slate-300">{t.message || "—"}</td>
                    <td className="px-4 py-3">
                      {t.phone_id ? (
                        <Link to={`/phones/${t.phone_id}/console`} className="font-mono text-xs text-accent-500 hover:underline">
                          {t.phone_id.slice(0, 8)}…
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-555">{t.id.slice(0, 8)}…</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : loading ? (
          <div className="px-4 py-8 text-sm text-ink-555">Loading tasks…</div>
        ) : (
          <EmptyState
            title="No tasks yet"
            body="Creating, starting, or stopping a phone enqueues work here. Register an image and create a phone to see the first job."
            primary={{ to: "/phones/create", label: "Create phone" }}
            secondary={{ to: "/images", label: "Android images" }}
          />
        )}
      </Panel>
    </div>
  );
}
