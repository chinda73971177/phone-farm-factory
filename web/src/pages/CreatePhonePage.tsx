import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, DeviceProfile, Network } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ErrorBanner, PageHeader } from "../components/ui";

const DEFAULT_PROFILE_ID = "compact";
const DEFAULT_PROJECT = "default";

type FormState = {
  name: string;
  image_id: string;
  profile_id: string;
  network_id: string;
  cpus: number;
  ram_mb: number;
  disk_gb: number;
  width: number;
  height: number;
  dpi: number;
};

function applyProfile(form: FormState, profile: DeviceProfile | undefined): FormState {
  if (!profile) return form;
  return {
    ...form,
    profile_id: profile.id,
    cpus: profile.cpus,
    ram_mb: profile.ram_mb,
    disk_gb: profile.disk_gb,
    width: profile.width ?? form.width,
    height: profile.height ?? form.height,
    dpi: profile.dpi ?? form.dpi,
  };
}

function suggestName(): string {
  const n = Math.floor(Math.random() * 9000) + 1000;
  return `phone-${n}`;
}

function pickBestImage(imgs: Array<{ id: string; name: string; version: string }>) {
  return imgs.find((i) => i.id !== "lab-stub" && !/stub/i.test(i.name)) || imgs[0];
}

export function CreatePhonePage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [images, setImages] = useState<Array<{ id: string; name: string; version: string }>>([]);
  const [profiles, setProfiles] = useState<DeviceProfile[]>([]);
  const [networks, setNetworks] = useState<Network[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [form, setForm] = useState<FormState>({
    name: suggestName(),
    image_id: "",
    profile_id: DEFAULT_PROFILE_ID,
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
    setCatalogLoading(true);
    setCatalogError(null);
    Promise.all([api.images(token), api.profiles(token), api.networks(token)])
      .then(([imgs, profs, nets]) => {
        setImages(imgs);
        setProfiles(profs);
        setNetworks(nets);
        setForm((f) => {
          const preferred =
            profs.find((p) => p.id === (f.profile_id || DEFAULT_PROFILE_ID)) ||
            profs.find((p) => p.id === DEFAULT_PROFILE_ID) ||
            profs[0];
          const image = pickBestImage(imgs);
          return applyProfile(
            {
              ...f,
              image_id: f.image_id || image?.id || "",
              network_id: f.network_id || nets[0]?.id || "",
            },
            preferred,
          );
        });
      })
      .catch((err) => setCatalogError(err instanceof Error ? err.message : "Failed to load catalog"))
      .finally(() => setCatalogLoading(false));
  }, [token]);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.id === form.profile_id),
    [profiles, form.profile_id],
  );
  const selectedImage = useMemo(
    () => images.find((i) => i.id === form.image_id),
    [images, form.image_id],
  );

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    const name = form.name.trim();
    if (!name) {
      setError("Enter a phone name.");
      return;
    }
    if (!form.image_id) {
      setError("Select an Android image (or register one under Images).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.createPhone(token, {
        name,
        project: DEFAULT_PROJECT,
        image_id: form.image_id,
        profile_id: form.profile_id || DEFAULT_PROFILE_ID,
        network_id: form.network_id || null,
        cpus: form.cpus,
        ram_mb: form.ram_mb,
        disk_gb: form.disk_gb,
        width: form.width,
        height: form.height,
        dpi: form.dpi,
      });
      navigate("/phones");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setBusy(false);
    }
  }

  const canCreate = Boolean(form.name.trim() && form.image_id && !busy && !catalogLoading);

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <PageHeader
        title="New phone"
        description="Name it, pick a size, create. Everything else uses safe defaults."
      />

      {catalogLoading && (
        <div className="rounded border border-ztc-border bg-white px-4 py-3 text-sm text-ztc-muted">
          Loading images and profiles…
        </div>
      )}
      {catalogError && <ErrorBanner>{catalogError}</ErrorBanner>}
      {error && <ErrorBanner>{error}</ErrorBanner>}

      <form onSubmit={onSubmit} className="space-y-4 rounded-lg border border-ztc-border bg-white p-4 shadow-card sm:p-5">
        <label className="block text-[13px] font-medium text-ztc-text">
          Name
          <div className="mt-1.5 flex gap-2">
            <input
              required
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              className="field-input mt-0"
              placeholder="phone-1001"
              pattern="[A-Za-z0-9][A-Za-z0-9_-]{0,62}"
              title="Letters, digits, _ and -"
              autoFocus
            />
            <button
              type="button"
              className="btn-secondary shrink-0"
              onClick={() => update("name", suggestName())}
            >
              Random
            </button>
          </div>
        </label>

        <fieldset>
          <legend className="text-[13px] font-medium text-ztc-text">Size</legend>
          <div className="mt-2 grid gap-2">
            {profiles.map((p) => {
              const active = form.profile_id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setForm((f) => applyProfile(f, p))}
                  className={[
                    "rounded-lg border px-3 py-2.5 text-left transition",
                    active
                      ? "border-ztc-blue bg-blue-50 ring-1 ring-ztc-blue"
                      : "border-ztc-border bg-white hover:border-ztc-blue/40",
                  ].join(" ")}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-ztc-text">{p.name}</span>
                    {p.id === DEFAULT_PROFILE_ID && (
                      <span className="text-[10px] font-medium uppercase text-ztc-blue">recommended</span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-ztc-muted">
                    {p.cpus} vCPU · {p.ram_mb} MiB · {p.width ?? "?"}×{p.height ?? "?"}
                  </div>
                  {p.description && (
                    <div className="mt-1 text-[11px] leading-snug text-ztc-muted">{p.description}</div>
                  )}
                </button>
              );
            })}
            {!catalogLoading && !profiles.length && (
              <p className="text-[12px] text-ztc-muted">No profiles available.</p>
            )}
          </div>
        </fieldset>

        <label className="block text-[13px] font-medium text-ztc-text">
          Android image
          <select
            className="field-input"
            value={form.image_id}
            disabled={catalogLoading || !images.length}
            onChange={(e) => update("image_id", e.target.value)}
            required
          >
            {!images.length && <option value="">No images registered</option>}
            {images.map((img) => (
              <option key={img.id} value={img.id}>
                {img.name} ({img.version})
                {img.id === "lab-stub" ? " — not bootable" : ""}
              </option>
            ))}
          </select>
          {selectedImage?.id === "lab-stub" && (
            <span className="mt-1 block text-[11px] text-ztc-amber">
              Lab stub cannot boot. Register a real Cuttlefish image under Images.
            </span>
          )}
        </label>

        <button
          type="button"
          className="text-[12px] font-medium text-ztc-blue"
          onClick={() => setShowAdvanced((v) => !v)}
        >
          {showAdvanced ? "Hide advanced" : "Advanced (CPU, RAM, display, network)"}
        </button>

        {showAdvanced && (
          <div className="space-y-3 rounded-lg border border-ztc-border bg-ztc-elev p-3">
            <div className="grid grid-cols-2 gap-2">
              <NumField label="CPU" value={form.cpus} min={1} max={16} onChange={(v) => update("cpus", v)} />
              <NumField label="RAM MiB" value={form.ram_mb} min={1024} step={256} onChange={(v) => update("ram_mb", v)} />
              <NumField label="Disk GiB" value={form.disk_gb} min={4} max={64} onChange={(v) => update("disk_gb", v)} />
              <NumField label="DPI" value={form.dpi} min={120} max={640} onChange={(v) => update("dpi", v)} />
              <NumField label="Width" value={form.width} min={320} onChange={(v) => update("width", v)} />
              <NumField label="Height" value={form.height} min={320} onChange={(v) => update("height", v)} />
            </div>
            <label className="block text-[12px] font-medium text-ztc-text">
              Network
              <select
                className="field-input"
                value={form.network_id}
                onChange={(e) => update("network_id", e.target.value)}
              >
                <option value="">None</option>
                {networks.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name} {n.cidr ? `(${n.cidr})` : ""}
                  </option>
                ))}
              </select>
            </label>
            {selectedProfile && (
              <p className="text-[11px] text-ztc-muted">
                Changing size above resets these from the profile. Tweaks here override for this phone only.
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-ztc-border pt-4 sm:flex-row sm:justify-between">
          <Link to="/phones" className="btn-secondary inline-flex min-h-10 items-center justify-center">
            Cancel
          </Link>
          <button type="submit" disabled={!canCreate} className="btn-primary min-h-10 px-5">
            {busy ? "Creating…" : "Create phone"}
          </button>
        </div>
      </form>
    </div>
  );
}

function NumField({
  label,
  value,
  onChange,
  min,
  max,
  step,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <label className="block text-[12px] font-medium text-ztc-text">
      {label}
      <input
        type="number"
        className="field-input"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
