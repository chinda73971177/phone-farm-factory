import { FormEvent, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, DeviceProfile, Network } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ErrorBanner, PageHeader } from "../components/ui";

const STEPS = ["Basics", "Hardware", "OS", "Network", "Storage", "Review"] as const;

/** Mirrors API PhoneCreate defaults (compact for 8 GiB nested Hyper-V). */
const DEFAULT_PROFILE_ID = "compact";
const DEFAULT_PROJECT = "default";
const DEFAULT_HARDWARE = {
  cpus: 2,
  ram_mb: 1536,
  disk_gb: 8,
  width: 720,
  height: 1280,
  dpi: 320,
} as const;

type FormState = {
  name: string;
  project: string;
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

export function CreatePhonePage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [images, setImages] = useState<Array<{ id: string; name: string; version: string }>>([]);
  const [profiles, setProfiles] = useState<DeviceProfile[]>([]);
  const [networks, setNetworks] = useState<Network[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stepHint, setStepHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<FormState>({
    name: "",
    project: DEFAULT_PROJECT,
    image_id: "",
    profile_id: DEFAULT_PROFILE_ID,
    network_id: "",
    ...DEFAULT_HARDWARE,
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
          const next = applyProfile(
            {
              ...f,
              image_id: f.image_id || imgs[0]?.id || "",
              network_id: f.network_id || nets[0]?.id || "",
            },
            preferred,
          );
          return preferred ? next : { ...next, profile_id: f.profile_id || DEFAULT_PROFILE_ID };
        });
      })
      .catch((err) => setCatalogError(err instanceof Error ? err.message : "Failed to load catalog"))
      .finally(() => setCatalogLoading(false));
  }, [token]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setStepHint(null);
  }

  const selectedImage = useMemo(() => images.find((i) => i.id === form.image_id), [images, form.image_id]);
  const selectedProfile = useMemo(() => profiles.find((p) => p.id === form.profile_id), [profiles, form.profile_id]);
  const selectedNetwork = useMemo(() => networks.find((n) => n.id === form.network_id), [networks, form.network_id]);

  function validateStep(n: number): string | null {
    if (n === 1) {
      if (!form.name.trim()) return "Enter a phone name to continue.";
      if (!form.project.trim()) return "Enter a project name.";
      if (!form.profile_id) return "Select a device profile.";
    }
    if (n === 2) {
      if (form.cpus < 1 || form.cpus > 16) return "CPU cores must be between 1 and 16.";
      if (form.ram_mb < 1024) return "RAM must be at least 1024 MiB.";
      if (form.width < 320 || form.height < 320) return "Display resolution looks invalid.";
      if (form.dpi < 120) return "DPI must be at least 120.";
    }
    if (n === 3) {
      if (!form.image_id) return "Select an Android image before continuing.";
      if (!images.length) return "No images are registered. Add one under Images first.";
    }
    if (n === 5) {
      if (form.disk_gb < 4) return "Persistent storage must be at least 4 GiB.";
    }
    if (n === 6) {
      if (!form.name.trim()) return "Phone name is required.";
      if (!form.image_id) return "An Android image must be selected before creating.";
    }
    return null;
  }

  const canCreate = Boolean(form.name.trim() && form.image_id && !busy);

  function goNext() {
    const issue = validateStep(step);
    if (issue) {
      setStepHint(issue);
      return;
    }
    setStepHint(null);
    setStep((s) => Math.min(6, s + 1));
  }

  function goToStep(target: number) {
    if (target <= step) {
      setStepHint(null);
      setStep(target);
      return;
    }
    for (let n = step; n < target; n++) {
      const issue = validateStep(n);
      if (issue) {
        setStepHint(issue);
        setStep(n);
        return;
      }
    }
    setStepHint(null);
    setStep(target);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    const issue = validateStep(6);
    if (issue) {
      setStepHint(issue);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        project: form.project.trim() || DEFAULT_PROJECT,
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
      <PageHeader title="Create Phone" description="Six-step provisioning wizard backed by the host engine." />

      <nav aria-label="Wizard progress" className="space-y-3">
        <div className="flex items-center justify-between text-xs font-medium text-ink-555">
          <span>
            Step {step} of {STEPS.length}
          </span>
          <span className="text-ink-900 dark:text-white">{STEPS[step - 1]}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-200/90 dark:bg-ink-800">
          <div
            className="h-full rounded-full bg-brand-500 transition-all duration-300"
            style={{ width: `${(step / STEPS.length) * 100}%` }}
          />
        </div>
        <ol className="flex flex-wrap gap-2">
          {STEPS.map((label, idx) => {
            const n = idx + 1;
            const done = n < step;
            const active = n === step;
            return (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => goToStep(n)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? "bg-brand-500 text-ink-950"
                      : done
                        ? "bg-brand-500/15 text-brand-600 dark:text-brand-400"
                        : "bg-slate-100 text-ink-555 dark:bg-ink-800 dark:text-slate-400"
                  }`}
                >
                  <span className="tabular-nums">{n}.</span> {label}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {catalogLoading && (
        <div className="panel-surface px-4 py-3 text-sm text-ink-555">Loading images, profiles, and networks…</div>
      )}
      {catalogError && <ErrorBanner>{catalogError}</ErrorBanner>}

      <form onSubmit={onSubmit} className="panel-surface space-y-5 p-5 sm:p-6">
        <div className="border-b border-surface-border pb-3 dark:border-ink-700">
          <h2 className="font-display text-lg font-semibold text-ink-900 dark:text-white">{STEPS[step - 1]}</h2>
          <p className="mt-0.5 text-sm text-ink-555">{stepBlurb(step)}</p>
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <Field label="Phone name" required hint="Letters, digits, _ and - only. Shown in inventory and console.">
              <input
                required
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                className="field-input"
                placeholder="e.g. farm-pixel-01"
                pattern="[A-Za-z0-9][A-Za-z0-9_-]{0,62}"
                title="Start with a letter or digit; use only A–Z, 0–9, _ or -"
                autoFocus
              />
            </Field>
            <Field label="Project" hint={`Defaults to “${DEFAULT_PROJECT}”. Same path-safe charset as phone name.`}>
              <input value={form.project} onChange={(e) => update("project", e.target.value)} className="field-input" />
            </Field>
            <Field
              label="Device profile"
              required
              hint={
                selectedProfile?.description ||
                "Compact is recommended on 8 GiB nested Hyper-V hosts."
              }
            >
              <select
                className="field-input"
                value={form.profile_id}
                disabled={catalogLoading || !profiles.length}
                onChange={(e) => {
                  const p = profiles.find((x) => x.id === e.target.value);
                  setForm((f) => applyProfile({ ...f, profile_id: e.target.value }, p));
                  setStepHint(null);
                }}
              >
                {!profiles.length && <option value="">No profiles available</option>}
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.cpus} vCPU / {p.ram_mb} MiB / {p.width ?? "?"}×{p.height ?? "?"}
                    {p.id === DEFAULT_PROFILE_ID ? " (recommended)" : ""}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <p className="text-xs text-ink-555">
              Pre-filled from the selected profile. Override only if the host has spare capacity.
            </p>
            <Field label="CPU cores" required>
              <input
                type="number"
                min={1}
                max={16}
                value={form.cpus}
                onChange={(e) => update("cpus", Number(e.target.value))}
                className="field-input"
              />
            </Field>
            <Field label="RAM (MiB)" required hint="Minimum 1024. Compact uses 1536.">
              <input
                type="number"
                min={1024}
                step={256}
                value={form.ram_mb}
                onChange={(e) => update("ram_mb", Number(e.target.value))}
                className="field-input"
              />
            </Field>
            <Field label="Display (width × height × dpi)" required>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input type="number" min={320} value={form.width} onChange={(e) => update("width", Number(e.target.value))} className="field-input" placeholder="width" aria-label="Width" />
                <input type="number" min={320} value={form.height} onChange={(e) => update("height", Number(e.target.value))} className="field-input" placeholder="height" aria-label="Height" />
                <input type="number" min={120} value={form.dpi} onChange={(e) => update("dpi", Number(e.target.value))} className="field-input" placeholder="dpi" aria-label="DPI" />
              </div>
            </Field>
          </div>
        )}

        {step === 3 && (
          <Field
            label="Android image"
            required
            hint={
              !images.length
                ? "Register an image under Images before provisioning."
                : selectedImage?.version === "stub"
                  ? "Lab stub is for UI/API testing only — a real Cuttlefish image is required to launch."
                  : "Required. Prefer a real Cuttlefish image for launch; lab-stub is selectable but not bootable."
            }
          >
            <select
              className="field-input"
              value={form.image_id}
              onChange={(e) => update("image_id", e.target.value)}
              required
              disabled={catalogLoading || !images.length}
            >
              {!images.length && <option value="">No images registered</option>}
              {images.map((img) => (
                <option key={img.id} value={img.id}>
                  {img.name} ({img.version})
                  {img.version === "stub" ? " — not bootable" : ""}
                </option>
              ))}
            </select>
          </Field>
        )}

        {step === 4 && (
          <Field label="Virtual network" hint="Optional. Default seed network is phonefarm (10.88.0.0/24).">
            <select
              className="field-input"
              value={form.network_id}
              onChange={(e) => update("network_id", e.target.value)}
              disabled={catalogLoading}
            >
              <option value="">None</option>
              {networks.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                  {n.cidr ? ` (${n.cidr})` : ""}
                </option>
              ))}
            </select>
          </Field>
        )}

        {step === 5 && (
          <Field label="Persistent storage (GiB)" required hint="Minimum 4 GiB. Profile default is usually 8–16.">
            <input
              type="number"
              min={4}
              value={form.disk_gb}
              onChange={(e) => update("disk_gb", Number(e.target.value))}
              className="field-input"
            />
          </Field>
        )}

        {step === 6 && (
          <div className="overflow-hidden rounded-lg border border-surface-border dark:border-ink-700">
            <ReviewRow label="Name" value={form.name.trim() || "—"} missing={!form.name.trim()} />
            <ReviewRow label="Project" value={form.project.trim() || DEFAULT_PROJECT} />
            <ReviewRow
              label="Profile"
              value={
                selectedProfile
                  ? `${selectedProfile.name}${selectedProfile.description ? ` — ${selectedProfile.description}` : ""}`
                  : form.profile_id || "—"
              }
            />
            <ReviewRow
              label="Image"
              value={selectedImage ? `${selectedImage.name} (${selectedImage.version})` : form.image_id || "—"}
              missing={!form.image_id}
            />
            <ReviewRow
              label="Network"
              value={selectedNetwork ? `${selectedNetwork.name}${selectedNetwork.cidr ? ` · ${selectedNetwork.cidr}` : ""}` : "None"}
            />
            <ReviewRow label="Hardware" value={`${form.cpus} vCPU / ${form.ram_mb} MiB / ${form.disk_gb} GiB`} />
            <ReviewRow
              label="Display"
              value={`${form.width}×${form.height} @${form.dpi}dpi`}
              last={Boolean(form.image_id) && selectedImage?.version !== "stub"}
            />
            {!form.image_id && (
              <p className="border-t border-surface-border bg-danger-50 px-4 py-2.5 text-sm text-danger-600 dark:border-ink-700 dark:bg-red-950/40 dark:text-red-300">
                Select an Android image on the OS step before creating.
              </p>
            )}
            {selectedImage?.version === "stub" && (
              <p className="border-t border-surface-border bg-amber-50 px-4 py-2.5 text-sm text-amber-800 dark:border-ink-700 dark:bg-amber-950/30 dark:text-amber-200">
                Lab stub image: create/API flows work, but launch needs a real Cuttlefish image under the images root.
              </p>
            )}
          </div>
        )}

        {stepHint && <ErrorBanner>{stepHint}</ErrorBanner>}
        {error && <ErrorBanner>{error}</ErrorBanner>}

        <div className="flex flex-col-reverse justify-between gap-3 border-t border-surface-border pt-4 sm:flex-row dark:border-ink-700">
          <button
            type="button"
            className="btn-secondary"
            disabled={step === 1}
            onClick={() => {
              setStepHint(null);
              setStep((s) => Math.max(1, s - 1));
            }}
          >
            Back
          </button>
          {step < 6 ? (
            <button type="button" className="btn-primary" onClick={goNext}>
              Next
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canCreate}
              title={!form.image_id ? "Select an Android image first" : !form.name.trim() ? "Enter a phone name" : undefined}
              className="btn-primary"
            >
              {busy ? "Provisioning…" : "Create phone"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

function stepBlurb(step: number): string {
  switch (step) {
    case 1:
      return "Name the instance and pick a hardware profile (Compact recommended).";
    case 2:
      return "Override CPU, RAM, and display if the host has spare capacity.";
    case 3:
      return "Choose an Android image. Lab stub is selectable but not bootable.";
    case 4:
      return "Attach a virtual network, or leave none.";
    case 5:
      return "Set persistent disk size for the phone (minimum 4 GiB).";
    case 6:
      return "Confirm settings, then provision.";
    default:
      return "";
  }
}

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="font-semibold text-ink-900 dark:text-white">
        {label}
        {required ? <span className="font-normal text-ink-555"> *</span> : null}
      </span>
      {hint && <span className="mt-0.5 block text-xs font-normal text-ink-555">{hint}</span>}
      {children}
    </label>
  );
}

function ReviewRow({
  label,
  value,
  missing,
  last,
}: {
  label: string;
  value: string;
  missing?: boolean;
  last?: boolean;
}) {
  return (
    <div
      className={`flex flex-col gap-0.5 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${
        last ? "" : "border-b border-surface-border dark:border-ink-700"
      }`}
    >
      <span className="text-ink-555">{label}</span>
      <span className={`font-medium sm:text-right ${missing ? "text-danger-600" : "text-ink-900 dark:text-white"}`}>
        {value}
      </span>
    </div>
  );
}
