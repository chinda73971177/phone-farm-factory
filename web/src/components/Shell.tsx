import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";

const farm = [
  { to: "/", label: "Overview", end: true },
  { to: "/phones", label: "Phones" },
  { to: "/images", label: "Images" },
  { to: "/tasks", label: "Tasks" },
];

const host = [
  { to: "/monitoring", label: "Host" },
  { to: "/networks", label: "Networks" },
  { to: "/storage", label: "Storage" },
];

const account = [
  { to: "/users", label: "Users" },
  { to: "/settings", label: "Settings" },
];

const mobileNav = [...farm, ...host, ...account];

export function Shell({ children }: { children?: React.ReactNode }) {
  const navigate = useNavigate();
  const { token, logout, user } = useAuth();

  return (
    <div className="flex min-h-[100dvh] bg-ztc-bg text-ztc-muted">
      <aside className="hidden w-[200px] shrink-0 flex-col border-r border-ztc-border bg-white lg:flex">
        <div className="flex h-12 items-center px-4">
          <span className="text-[13px] font-semibold tracking-tight text-ztc-text">Phone Farm</span>
        </div>

        <nav className="flex flex-1 flex-col gap-6 px-2 py-3">
          <NavGroup label="Farm" items={farm} />
          <NavGroup label="Host" items={host} />
          <NavGroup label="Account" items={account} />
        </nav>

        <div className="border-t border-ztc-border px-3 py-3">
          <div className="truncate text-[12px] text-ztc-text">{user?.email || user?.name || "—"}</div>
          <div className="mt-0.5 text-[11px] capitalize text-ztc-muted">{user?.role || ""}</div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-ztc-border bg-white px-3 sm:px-4 lg:px-6"
          style={{ paddingTop: "env(safe-area-inset-top)" }}
        >
          <span className="text-[13px] font-semibold text-ztc-text lg:hidden">Phone Farm</span>
          <div className="ml-auto flex items-center gap-2">
            {token ? (
              <button
                type="button"
                className="btn-ghost min-h-10 px-3"
                onClick={() => {
                  logout();
                  navigate("/login");
                }}
              >
                Sign out
              </button>
            ) : (
              <button type="button" className="btn-primary min-h-10" onClick={() => navigate("/login")}>
                Sign in
              </button>
            )}
          </div>
        </header>

        <div className="sticky top-12 z-20 flex gap-1 overflow-x-auto border-b border-ztc-border bg-white px-2 py-1.5 [-webkit-overflow-scrolling:touch] lg:hidden">
          {mobileNav.map((item) => (
            <NavLink
              key={`m-${item.label}`}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                [
                  "inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-md px-3 text-[12px]",
                  isActive ? "bg-ztc-elev font-medium text-ztc-text" : "text-ztc-muted",
                ].join(" ")
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>

        <main className="flex-1 overflow-auto p-3 sm:p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}

function NavGroup({
  label,
  items,
}: {
  label: string;
  items: { to: string; label: string; end?: boolean }[];
}) {
  return (
    <div>
      <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wider text-ztc-muted/80">
        {label}
      </div>
      <div className="flex flex-col">
        {items.map((item) => (
          <NavLink
            key={item.label}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              [
                "rounded-md px-2 py-1.5 text-[13px] transition",
                isActive
                  ? "bg-blue-50 font-medium text-ztc-blue"
                  : "text-ztc-muted hover:bg-ztc-elev hover:text-ztc-text",
              ].join(" ")
            }
          >
            {item.label}
          </NavLink>
        ))}
      </div>
    </div>
  );
}
