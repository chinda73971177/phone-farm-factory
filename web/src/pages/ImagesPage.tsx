import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

export function ImagesPage() {
  const { token } = useAuth();
  const [images, setImages] = useState<Array<{ id: string; name: string; version: string; arch: string }>>([]);

  useEffect(() => {
    if (!token) return;
    api.images(token).then(setImages).catch(console.error);
  }, [token]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-semibold">Android Images</h1>
        <p className="mt-1 text-slate-500">
          Register unpacked Cuttlefish image directories on the host via the API or CLI, then select them when creating phones.
        </p>
      </header>
      <div className="rounded-xl border border-slate-200/80 bg-white/70 p-5 dark:border-slate-800 dark:bg-ink-900/60">
        <pre className="overflow-x-auto text-xs text-slate-600 dark:text-slate-300">{`phonefarm-engine register-image /opt/phonefarm/images/aosp_cf_x86_64_phone --name aosp_cf --version local
# or
curl -X POST /api/images -H "Authorization: Bearer $TOKEN" \\
  -d '{"name":"aosp_cf","version":"local","path":"/opt/phonefarm/images/aosp_cf_x86_64_phone"}'`}</pre>
      </div>
      <ul className="space-y-2">
        {images.map((img) => (
          <li key={img.id} className="rounded-lg border border-slate-200/80 px-4 py-3 dark:border-slate-800">
            <div className="font-medium">{img.name}</div>
            <div className="text-sm text-slate-500">
              {img.version} · {img.arch} · {img.id}
            </div>
          </li>
        ))}
        {!images.length && <li className="text-slate-500">No images registered yet.</li>}
      </ul>
    </div>
  );
}
