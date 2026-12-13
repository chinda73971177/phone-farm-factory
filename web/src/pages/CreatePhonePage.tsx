import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

export function CreatePhonePage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [images, setImages] = useState<Array<{ id: string; name: string; version: string }>>([]);
  const [profiles, setProfiles] = useState<Array<{ id: string; name: string; cpus: number; ram_mb: number; disk_gb: number }>>([]);
  const [networks, setNetworks] = useState<Array<{ id: string; name: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: "",
    project: "default",
    image_id: "",
    profile_id: "compact",
    network_id: "",
    cpus: 2,
    ram_mb: 1536,
    disk_gb: 8,
    width: 720,
    height: 1280,
    dpi: 320,
  });

  useEffect(() => {
    if (!token) return;
    Promise.all([api.images(token), api.profiles(token), api.networks(token)]).then(([imgs, profs, nets]) => {
      setImages(imgs);
      setProfiles(profs);
      setNetworks(nets);
      setForm((f) => ({
        ...f,
        image_id: imgs[0]?.id || "",
        profile_id: profs[0]?.id || "compact",
        network_id: nets[0]?.id || "",
        cpus: profs[0]?.cpus || 2,
        ram_mb: profs[0]?.ram_mb || 1536,
        disk_gb: profs[0]?.disk_gb || 8,
      }));
    });
  }, [token]);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const payload = {
        ...form,
        network_id: form.network_id || null,
      };
      await api.createPhone(token, payload);
      navigate("/tasks");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="font-display text-3xl font-semibold">Create Phone</h1>
        <p className="mt-1 text-slate-500">Azure-style wizard backed by the real provisioning engine.</p>
      </header>
      <div className="flex gap-2 text-sm">
        {["Basics", "Hardware", "OS", "Network", "Storage", "Review"].map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx + 1)}
            className={`rounded-full px-3 py-1 ${step === idx + 1 ? "bg-accent-500 text-white" : "bg-slate-200/70 dark:bg-ink-800"}`}
          >
            {idx + 1}. {label}
          </button>
        ))}
      </div>
      <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-slate-200/80 bg-white/70 p-5 dark:border-slate-800 dark:bg-ink-900/60">
        {step === 1 && (
          <>
            <Field label="Phone name">
              <input required value={form.name} onChange={(e) => update("name", e.target.value)} className="field" />
            </Field>
            <Field label="Project">
              <input value={form.project} onChange={(e) => update("project", e.target.value)} className="field" />
            </Field>
            <Field label="Device profile">
              <select
                className="field"
                value={form.profile_id}
                onChange={(e) => {
                  const p = profiles.find((x) => x.id === e.target.value);
                  update("profile_id", e.target.value);
                  if (p) {
                    update("cpus", p.cpus);
                    update("ram_mb", p.ram_mb);
                    update("disk_gb", p.disk_gb);
                  }
                }}
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}
        {step === 2 && (
          <>
            <Field label="CPU cores">
              <input type="number" min={1} max={8} value={form.cpus} onChange={(e) => update("cpus", Number(e.target.value))} className="field" />
            </Field>
            <Field label="RAM (MiB)">
              <input type="number" min={1024} step={256} value={form.ram_mb} onChange={(e) => update("ram_mb", Number(e.target.value))} className="field" />
            </Field>
            <Field label="Display">
              <div className="grid grid-cols-3 gap-2">
                <input type="number" value={form.width} onChange={(e) => update("width", Number(e.target.value))} className="field" placeholder="width" />
                <input type="number" value={form.height} onChange={(e) => update("height", Number(e.target.value))} className="field" placeholder="height" />
                <input type="number" value={form.dpi} onChange={(e) => update("dpi", Number(e.target.value))} className="field" placeholder="dpi" />
              </div>
            </Field>
          </>
        )}
        {step === 3 && (
          <Field label="Android image">
            <select className="field" value={form.image_id} onChange={(e) => update("image_id", e.target.value)} required>
              {!images.length && <option value="">No images registered</option>}
              {images.map((img) => (
                <option key={img.id} value={img.id}>
                  {img.name} ({img.version})
                </option>
              ))}
            </select>
          </Field>
        )}
        {step === 4 && (
          <Field label="Virtual network">
            <select className="field" value={form.network_id} onChange={(e) => update("network_id", e.target.value)}>
              {networks.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {step === 5 && (
          <Field label="Persistent storage (GiB)">
            <input type="number" min={4} value={form.disk_gb} onChange={(e) => update("disk_gb", Number(e.target.value))} className="field" />
          </Field>
        )}
        {step === 6 && (
          <div className="space-y-2 text-sm">
            <div>Name: {form.name || "—"}</div>
            <div>Profile: {form.profile_id}</div>
            <div>Image: {form.image_id || "—"}</div>
            <div>
              Hardware: {form.cpus} vCPU / {form.ram_mb} MiB / {form.disk_gb} GiB
            </div>
            <div>
              Display: {form.width}×{form.height} @{form.dpi}dpi
            </div>
          </div>
        )}
        {error && <div className="text-sm text-red-500">{error}</div>}
        <div className="flex justify-between pt-2">
          <button type="button" className="rounded-md border px-4 py-2 dark:border-slate-700" disabled={step === 1} onClick={() => setStep((s) => Math.max(1, s - 1))}>
            Back
          </button>
          {step < 6 ? (
            <button type="button" className="rounded-md bg-accent-500 px-4 py-2 text-white" onClick={() => setStep((s) => Math.min(6, s + 1))}>
              Next
            </button>
          ) : (
            <button disabled={busy || !form.image_id || !form.name} className="rounded-md bg-accent-500 px-4 py-2 text-white disabled:opacity-50">
              {busy ? "Provisioning…" : "Create phone"}
            </button>
          )}
        </div>
      </form>
      <style>{`.field{margin-top:0.25rem;width:100%;border-radius:0.375rem;border:1px solid rgb(203 213 225);background:white;padding:0.5rem 0.75rem} .dark .field{border-color:rgb(51 65 85);background:#0b1220}`}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      {label}
      {children}
    </label>
  );
}
