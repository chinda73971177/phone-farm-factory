import { Link } from "react-router-dom";
import { PageHeader, Panel, PanelHeader } from "../components/ui";

const notes = [
  {
    title: "Credentials",
    body: "Change the bootstrap admin password via environment variables before any public exposure. Keep SSH credentials and .env files out of git; use .env.example as the template.",
  },
  {
    title: "Runtime topology",
    body: "Virtualization services (KVM / Cuttlefish / OVS) run on the Linux host. Docker Compose runs API, UI, and database only — not the hypervisor stack.",
  },
  {
    title: "Capacity guidance",
    body: "Host VM target: 8 vCPU / 16 GiB. Prefer the Fast profile (480p) for snappy nested phones; watch Monitoring before provisioning fleets.",
  },
  {
    title: "Image workflow",
    body: "Register unpacked Cuttlefish image directories on the host, then create phones. Snapshots, backups, and APK catalog UIs are staged in navigation for later phases.",
  },
];

export function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Deployment defaults and security notes for operators."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/agents" className="rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700">
              Agents
            </Link>
            <Link to="/monitoring" className="rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700">
              Open monitoring
            </Link>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {notes.map((note) => (
          <Panel key={note.title}>
            <PanelHeader title={note.title} />
            <p className="px-4 py-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{note.body}</p>
          </Panel>
        ))}
      </div>

      <Panel>
        <PanelHeader title="Theme" />
        <p className="px-4 py-4 text-sm text-slate-600 dark:text-slate-300">
          Dark / light mode is controlled from the sidebar footer and persists in this browser. Brand CTAs use mint
          green (#3ADA9B) with blue accents for links, on Plus Jakarta Sans — matching the ZTCHosting clear-color shell.
        </p>
      </Panel>
    </div>
  );
}
