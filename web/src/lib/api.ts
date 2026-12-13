// Empty string = same-origin (nginx proxies /api). Local Vite defaults to :8000.
const API_BASE =
  import.meta.env.VITE_API_BASE_URL !== undefined
    ? import.meta.env.VITE_API_BASE_URL
    : "http://localhost:8000";

export function phoneScreenshotUrl(id: string): string {
  return `${API_BASE}/api/phones/${id}/screenshot`;
}

/** Fetch a live ADB screencap as an object URL (caller must revoke). */
export async function fetchPhoneScreenshot(token: string, id: string): Promise<string> {
  const res = await fetch(phoneScreenshotUrl(id), {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export type Phone = {
  id: string;
  name: string;
  status: string;
  cpus: number;
  ram_mb: number;
  disk_gb: number;
  width: number;
  height: number;
  dpi: number;
  project_id?: string | null;
  owner_id?: string | null;
  image_id?: string | null;
  profile_id?: string | null;
  network_id?: string | null;
  home_dir?: string;
  adb_serial?: string | null;
  adb_port?: number | null;
  webrtc_port?: number | null;
  ip_address?: string | null;
  error?: string | null;
  meta?: Record<string, unknown>;
  created_at: string;
  updated_at?: string;
};

export type DeviceProfile = {
  id: string;
  name: string;
  cpus: number;
  ram_mb: number;
  disk_gb: number;
  width?: number;
  height?: number;
  dpi?: number;
  description?: string;
};

export type Network = {
  id: string;
  name: string;
  cidr: string;
  gateway?: string;
  bridge?: string;
};

export type HostStats = {
  cpus: number | null;
  mem_total_kb: number | null;
  mem_available_kb: number | null;
  disk_total_gb: number | null;
  disk_free_gb: number | null;
  kvm: boolean;
  cuttlefish: boolean;
  phone_counts: Record<string, number>;
};

export type Task = {
  id: string;
  type: string;
  status: string;
  message: string;
  phone_id?: string | null;
  steps?: unknown[];
  created_at?: string;
  updated_at?: string;
};

export type Agent = {
  id: string;
  name: string;
  role: string;
  purpose: string;
  enabled: boolean;
  model_hint: string;
  system_prompt: string;
  tools: string[];
  phone_create_steps: string[];
  created_at: string;
  updated_at: string;
};

async function request<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export async function login(username: string, password: string) {
  const body = new URLSearchParams();
  body.set("username", username);
  body.set("password", password);
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error("Login failed");
  return res.json() as Promise<{ access_token: string }>;
}

export const api = {
  me: (token: string) => request<{ id: string; email: string; name: string; role: string }>("/api/auth/me", {}, token),
  phones: (token: string) => request<Phone[]>("/api/phones", {}, token),
  phone: (token: string, id: string) => request<Phone>(`/api/phones/${id}`, {}, token),
  host: (token: string) => request<HostStats>("/api/monitoring/host", {}, token),
  images: (token: string) => request<Array<{ id: string; name: string; version: string; arch: string }>>("/api/images", {}, token),
  profiles: (token: string) => request<DeviceProfile[]>("/api/profiles", {}, token),
  networks: (token: string) => request<Network[]>("/api/networks", {}, token),
  tasks: (token: string) => request<Task[]>("/api/tasks", {}, token),
  agents: (token: string) => request<Agent[]>("/api/agents", {}, token),
  agent: (token: string, id: string) => request<Agent>(`/api/agents/${id}`, {}, token),
  patchAgent: (token: string, id: string, body: { enabled: boolean }) =>
    request<Agent>(`/api/agents/${id}`, { method: "PATCH", body: JSON.stringify(body) }, token),
  createPhone: (token: string, payload: Record<string, unknown>) =>
    request<Task>("/api/phones", { method: "POST", body: JSON.stringify(payload) }, token),
  startPhone: (token: string, id: string) => request<Phone>(`/api/phones/${id}/start`, { method: "POST" }, token),
  stopPhone: (token: string, id: string) => request<Phone>(`/api/phones/${id}/stop`, { method: "POST" }, token),
  rebootPhone: (token: string, id: string) => request<Phone>(`/api/phones/${id}/reboot`, { method: "POST" }, token),
  bulkStartPhones: (token: string, phone_ids: string[]) =>
    request<{ ok: boolean; results: unknown[]; errors: Array<{ phone_id: string; name: string; error: string }> }>(
      `/api/phones/bulk/start`,
      { method: "POST", body: JSON.stringify({ phone_ids }) },
      token,
    ),
  bulkStopPhones: (token: string, phone_ids: string[]) =>
    request<{ ok: boolean; results: unknown[]; errors: Array<{ phone_id: string; name: string; error: string }> }>(
      `/api/phones/bulk/stop`,
      { method: "POST", body: JSON.stringify({ phone_ids }) },
      token,
    ),
  bulkRebootPhones: (token: string, phone_ids: string[]) =>
    request<{ ok: boolean; results: unknown[]; errors: Array<{ phone_id: string; name: string; error: string }> }>(
      `/api/phones/bulk/reboot`,
      { method: "POST", body: JSON.stringify({ phone_ids }) },
      token,
    ),
  syncPhoneStatus: (token: string, id: string) =>
    request<{ phone: Phone; live: Record<string, unknown> }>(`/api/phones/${id}/status/sync`, { method: "POST" }, token),
  phoneLogs: (token: string, id: string, lines = 120) =>
    request<{ phone_id: string; path: string; lines: string }>(`/api/phones/${id}/logs?lines=${lines}`, {}, token),
  phoneProps: (token: string, id: string) =>
    request<{ phone_id: string; adb_serial: string; props: Record<string, string> }>(`/api/phones/${id}/props`, {}, token),
  deletePhone: (token: string, id: string) => request(`/api/phones/${id}`, { method: "DELETE" }, token),
  phoneEndpoints: (token: string, id: string) =>
    request<{ phone_id: string; webrtc_device_id?: string; endpoints: Record<string, string | null> }>(
      `/api/phones/${id}/endpoints`,
      {},
      token,
    ),
  phoneInput: (token: string, id: string, body: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/phones/${id}/input`, { method: "POST", body: JSON.stringify(body) }, token),
  phoneInputBatch: (token: string, id: string, actions: Array<Record<string, unknown>>) =>
    request<{ ok: boolean; results: unknown[] }>(
      `/api/phones/${id}/input/batch`,
      { method: "POST", body: JSON.stringify({ actions }) },
      token,
    ),
  broadcastInput: (
    token: string,
    body: {
      phone_ids: string[];
      action: Record<string, unknown>;
      source_width?: number;
      source_height?: number;
    },
  ) =>
    request<{ ok: boolean; results: unknown[]; errors: Array<{ phone_id: string; name: string; error: string }> }>(
      `/api/phones/broadcast/input`,
      { method: "POST", body: JSON.stringify(body) },
      token,
    ),
  broadcastInstall: async (token: string, phoneIds: string[], file: File) => {
    const form = new FormData();
    form.append("phone_ids", phoneIds.join(","));
    form.append("apk", file);
    const res = await fetch(`${API_BASE}/api/phones/broadcast/install`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    if (!res.ok) throw new Error((await res.text()) || res.statusText);
    return res.json() as Promise<{
      ok: boolean;
      results: Array<{ phone_id: string; name: string; ok: boolean }>;
      errors: Array<{ phone_id: string; name: string; error: string }>;
    }>;
  },
  health: () => request<{ status: string }>("/api/health"),
};
