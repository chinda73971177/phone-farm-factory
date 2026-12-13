import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, Agent } from "../lib/api";
import { useAuth } from "../lib/auth";
import { PageHeader, Panel, PanelHeader, StatusBadge } from "../components/ui";

export function AgentsPage() {
  const { token, user } = useAuth();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const isAdmin = user?.role === "admin";

  const load = useCallback(() => {
    if (!token) return;
    api
      .agents(token)
      .then(setAgents)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load agents"));
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleEnabled(agent: Agent) {
    if (!token || !isAdmin) return;
    setBusyId(agent.id);
    setError(null);
    try {
      const updated = await api.patchAgent(token, agent.id, { enabled: !agent.enabled });
      setAgents((rows) => rows.map((row) => (row.id === updated.id ? updated : row)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update agent");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agents"
        description="AI assistants for phone-creation workflows: preflight, capacity, images, smoke tests, and console health."
        actions={
          <Link to="/phones/create" className="rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700">
            Create phone
          </Link>
        }
      />

      {error && <div className="text-sm text-rose-500">{error}</div>}

      {!agents.length && !error ? (
        <Panel>
          <p className="px-4 py-8 text-center text-sm text-slate-500">Loading agents…</p>
        </Panel>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {agents.map((agent) => (
            <Panel key={agent.id}>
              <PanelHeader
                title={agent.name}
                action={
                  <div className="flex items-center gap-2">
                    <StatusBadge status={agent.enabled ? "enabled" : "disabled"} />
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={busyId === agent.id}
                        onClick={() => toggleEnabled(agent)}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 disabled:opacity-50"
                      >
                        {agent.enabled ? "Disable" : "Enable"}
                      </button>
                    )}
                  </div>
                }
              />
              <div className="space-y-4 px-4 py-4 text-sm">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">Role</div>
                  <p className="mt-1 text-slate-700 dark:text-slate-200">{agent.role}</p>
                </div>
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">Purpose</div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{agent.purpose}</p>
                </div>
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">Model hint</div>
                  <p className="mt-1 font-mono text-xs text-slate-500">{agent.model_hint || "—"}</p>
                </div>
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">Create steps</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {agent.phone_create_steps.map((step) => (
                      <span
                        key={step}
                        className="rounded bg-slate-500/10 px-2 py-0.5 text-xs text-slate-600 dark:text-slate-300"
                      >
                        {step}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">Tools</div>
                  <ul className="mt-2 space-y-1 text-slate-600 dark:text-slate-300">
                    {agent.tools.map((tool) => (
                      <li key={tool} className="flex gap-2 font-mono text-xs">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                        <span>{tool}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <details className="rounded-md border border-slate-200/70 dark:border-ink-700">
                  <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-slate-500">
                    System prompt
                  </summary>
                  <p className="border-t border-slate-200/70 px-3 py-3 text-xs leading-relaxed text-slate-600 dark:border-ink-700 dark:text-slate-300">
                    {agent.system_prompt}
                  </p>
                </details>
                <div className="font-mono text-[11px] text-slate-400">{agent.id}</div>
              </div>
            </Panel>
          ))}
        </div>
      )}

      {!isAdmin && (
        <p className="text-xs text-slate-500">
          Enable/disable toggles require an admin account. See{" "}
          <Link to="/settings" className="text-accent-600 hover:underline">
            Settings
          </Link>
          .
        </p>
      )}
    </div>
  );
}
