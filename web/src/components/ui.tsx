import { Link } from "react-router-dom";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-lg border border-slate-200/80 bg-white/75 dark:border-slate-800 dark:bg-ink-900/55 ${className}`}
    >
      {children}
    </div>
  );
}

export function PanelHeader({
  title,
  action,
}: {
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-200/70 px-4 py-3 dark:border-slate-800">
      <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
      {action}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase();
  const tone =
    key === "running" || key === "ready" || key === "completed" || key === "success"
      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
      : key === "starting" || key === "provisioning" || key === "pending" || key === "queued" || key === "running_task"
        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
        : key === "error" || key === "failed" || key === "stopped" || key === "missing"
          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
          : "bg-slate-500/15 text-slate-600 dark:text-slate-300";

  return (
    <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium capitalize ${tone}`}>
      {status}
    </span>
  );
}

export function EmptyState({
  title,
  body,
  primary,
  secondary,
}: {
  title: string;
  body: string;
  primary?: { to: string; label: string };
  secondary?: { to: string; label: string };
}) {
  return (
    <div className="px-4 py-10 text-center">
      <div className="font-display text-lg font-semibold">{title}</div>
      <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500 dark:text-slate-400">{body}</p>
      {(primary || secondary) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          {primary && (
            <Link to={primary.to} className="rounded-md bg-accent-500 px-4 py-2 text-sm font-medium text-white hover:bg-accent-600">
              {primary.label}
            </Link>
          )}
          {secondary && (
            <Link to={secondary.to} className="rounded-md border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">
              {secondary.label}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

export function Metric({
  label,
  value,
  hint,
  ok,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  ok?: boolean | null;
}) {
  return (
    <div className="border-b border-slate-200/70 px-4 py-3 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0 dark:border-slate-800">
      <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500">
        {label}
        {ok != null && (
          <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-emerald-500" : "bg-rose-500"}`} aria-hidden />
        )}
      </div>
      <div className="mt-1.5 font-display text-2xl font-semibold tracking-tight">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

export function PlaceholderPage({
  title,
  description,
  bullets,
  primary,
  secondary,
}: {
  title: string;
  description: string;
  bullets: string[];
  primary?: { to: string; label: string };
  secondary?: { to: string; label: string };
}) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />
      <Panel>
        <PanelHeader title="Coming online" />
        <div className="space-y-4 px-4 py-5">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This section is wired into navigation and will connect to host-side services in a later phase. Until then,
            use the existing flows below.
          </p>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
            {bullets.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent-500" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          {(primary || secondary) && (
            <div className="flex flex-wrap gap-3 pt-2">
              {primary && (
                <Link to={primary.to} className="rounded-md bg-accent-500 px-4 py-2 text-sm font-medium text-white hover:bg-accent-600">
                  {primary.label}
                </Link>
              )}
              {secondary && (
                <Link to={secondary.to} className="rounded-md border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">
                  {secondary.label}
                </Link>
              )}
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
