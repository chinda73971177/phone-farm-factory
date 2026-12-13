import { NavLink } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../lib/auth";

const navGroups = [
  {
    label: "Compute",
    links: [
      ["/", "Overview"],
      ["/phones", "Virtual Phones"],
      ["/phones/create", "Create Phone"],
      ["/profiles", "Device Profiles"],
    ],
  },
  {
    label: "Images & apps",
    links: [
      ["/images", "Android Images"],
      ["/apps", "Apps"],
    ],
  },
  {
    label: "Network & storage",
    links: [
      ["/networks", "Networks"],
      ["/storage", "Storage"],
      ["/snapshots", "Snapshots"],
      ["/backups", "Backups"],
    ],
  },
  {
    label: "Operations",
    links: [
      ["/monitoring", "Monitoring"],
      ["/tasks", "Tasks"],
    ],
  },
  {
    label: "Admin",
    links: [
      ["/users", "Users"],
      ["/settings", "Settings"],
    ],
  },
] as const;

export function Shell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const [dark, setDark] = useState(() => localStorage.getItem("pff_theme") !== "light");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("pff_theme", dark ? "dark" : "light");
  }, [dark]);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="flex flex-col border-b border-slate-200/70 bg-white/85 px-3 py-5 backdrop-blur dark:border-slate-800 dark:bg-ink-900/85 lg:border-b-0 lg:border-r">
        <div className="mb-6 px-2">
          <div className="font-display text-xl font-semibold tracking-tight">Phone Farm</div>
          <div className="text-[11px] uppercase tracking-[0.22em] text-accent-500">Factory</div>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto">
          {navGroups.map((group) => (
            <div key={group.label}>
              <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                {group.label}
              </div>
              <div className="flex flex-wrap gap-1 lg:flex-col">
                {group.links.map(([to, label]) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === "/" || to === "/phones"}
                    className={({ isActive }) =>
                      `rounded-md px-2.5 py-1.5 text-sm transition ${
                        isActive
                          ? "bg-accent-500 text-white"
                          : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-ink-800"
                      }`
                    }
                  >
                    {label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-6 space-y-3 border-t border-slate-200/70 px-2 pt-4 text-sm dark:border-slate-800">
          <div className="truncate text-slate-500" title={user?.email}>
            {user?.email}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700"
              onClick={() => setDark((v) => !v)}
            >
              {dark ? "Light mode" : "Dark mode"}
            </button>
            <button type="button" className="rounded-md px-2 py-1.5 text-xs text-accent-600 hover:underline" onClick={logout}>
              Sign out
            </button>
          </div>
        </div>
      </aside>
      <main className="px-4 py-6 sm:px-8">{children}</main>
    </div>
  );
}
