export function SettingsPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-semibold">Settings</h1>
        <p className="mt-1 text-slate-500">Deployment defaults and security notes for operators.</p>
      </header>
      <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white/70 p-5 text-sm dark:border-slate-800 dark:bg-ink-900/60">
        <p>Change the bootstrap admin password via environment variables before any public exposure.</p>
        <p>Keep SSH credentials and `.env` files out of git. Use `.env.example` as the template.</p>
        <p>Virtualization services (KVM/Cuttlefish/OVS) run on the Linux host; Docker Compose runs API/UI/DB only.</p>
        <p>Recommended minimum for one compact Cuttlefish phone: 4+ host vCPU and 8+ GiB RAM.</p>
      </div>
    </div>
  );
}
