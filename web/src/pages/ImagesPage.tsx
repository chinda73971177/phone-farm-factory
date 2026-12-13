import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { EmptyState, ErrorBanner, PageHeader, Panel, PanelHeader } from "../components/ui";

export function ImagesPage() {
  const { token } = useAuth();
  const [images, setImages] = useState<Array<{ id: string; name: string; version: string; arch: string }>>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api
      .images(token)
      .then(setImages)
      .catch((e) => setError(String(e)));
  }, [token]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Android Images"
        description="Registered Cuttlefish image directories on the host. Select one when creating phones."
        actions={
          <Link to="/phones/create" className={images.length ? "btn-primary" : "btn-secondary"}>
            Create phone
          </Link>
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <Panel>
        <PanelHeader title="How to register" />
        <div className="space-y-3 px-4 py-4 text-sm text-ink-555 dark:text-slate-300">
          <p>
            Unpack a Cuttlefish image on the Linux host, then register the directory with the engine CLI or API. Images
            are not uploaded through this UI. Bootstrap may seed a <code className="text-xs">lab-stub</code> placeholder
            under the images root for wizard/API testing; it is not bootable — launch still needs a real Cuttlefish image.
          </p>
          <pre className="overflow-x-auto rounded-lg border border-surface-border bg-ink-900 p-3 font-mono text-[11px] leading-relaxed text-slate-200 dark:border-ink-700">
            {`phonefarm-engine register-image /opt/phonefarm/images/aosp_cf_x86_64_phone \\
  --name aosp_cf --version local

# or
curl -X POST /api/images -H "Authorization: Bearer $TOKEN" \\
  -d '{"name":"aosp_cf","version":"local","path":"/opt/phonefarm/images/aosp_cf_x86_64_phone"}'`}
          </pre>
        </div>
      </Panel>

      <Panel>
        <PanelHeader title={`Registered (${images.length})`} />
        {images.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-[11px] uppercase tracking-[0.12em] text-ink-555">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Version</th>
                  <th className="px-4 py-3 font-medium">Arch</th>
                  <th className="px-4 py-3 font-medium">ID</th>
                </tr>
              </thead>
              <tbody>
                {images.map((img) => (
                  <tr key={img.id} className="border-t border-surface-border dark:border-ink-700">
                    <td className="px-4 py-3 font-medium text-ink-900 dark:text-white">{img.name}</td>
                    <td className="px-4 py-3 text-ink-555">{img.version}</td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-555">{img.arch}</td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-555">{img.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No images registered"
            body="Register an unpacked Cuttlefish image on the host first. After it appears here, you can create virtual phones."
            primary={{ to: "/phones/create", label: "Create phone (after register)" }}
            secondary={{ to: "/settings", label: "Operator notes" }}
          />
        )}
      </Panel>
    </div>
  );
}
