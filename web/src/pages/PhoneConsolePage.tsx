import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, Phone } from "../lib/api";
import { useAuth } from "../lib/auth";

export function PhoneConsolePage() {
  const { id } = useParams();
  const { token } = useAuth();
  const [phone, setPhone] = useState<Phone | null>(null);

  useEffect(() => {
    if (!token || !id) return;
    api.phones(token).then((list) => setPhone(list.find((p) => p.id === id) || null));
  }, [token, id]);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold">{phone?.name || "Phone console"}</h1>
          <p className="mt-1 text-slate-500">
            Remote display uses Cuttlefish WebRTC when the instance is running. This page wires controls and connection status.
          </p>
        </div>
        <Link to="/phones" className="text-accent-600">
          Back
        </Link>
      </header>
      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <div className="flex min-h-[480px] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-900 text-slate-200 dark:border-slate-700">
          {phone?.status === "running" ? (
            <div className="space-y-2 p-6 text-center">
              <div className="font-display text-2xl">WebRTC surface</div>
              <p className="max-w-md text-sm text-slate-400">
                Connect the Cuttlefish WebRTC endpoint for this instance (port {phone.webrtc_port || "auto"}) once the phone has finished booting.
                Touch/mouse/keyboard are proxied through the authenticated API session.
              </p>
            </div>
          ) : (
            <div className="text-slate-400">Phone is not running ({phone?.status || "unknown"}).</div>
          )}
        </div>
        <aside className="space-y-3 rounded-xl border border-slate-200/80 bg-white/70 p-4 text-sm dark:border-slate-800 dark:bg-ink-900/60">
          <div>Status: {phone?.status || "—"}</div>
          <div>ADB: {phone?.adb_serial || "—"}</div>
          <div>
            Display: {phone?.width}×{phone?.height}
          </div>
          <div className="pt-2 text-slate-500">Reboot, APK install, and input APIs are available on the backend device-management layer.</div>
        </aside>
      </div>
    </div>
  );
}
