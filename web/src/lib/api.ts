const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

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

export async function login(email: string, password: string) {
  const body = new URLSearchParams();
  body.set("username", email);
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
  createPhone: (token: string, payload: Record<string, unknown>) =>
    request<Task>("/api/phones", { method: "POST", body: JSON.stringify(payload) }, token),
  startPhone: (token: string, id: string) => request<Phone>(`/api/phones/${id}/start`, { method: "POST" }, token),
  stopPhone: (token: string, id: string) => request<Phone>(`/api/phones/${id}/stop`, { method: "POST" }, token),
  deletePhone: (token: string, id: string) => request(`/api/phones/${id}`, { method: "DELETE" }, token),
  health: () => request<{ status: string }>("/api/health"),
};
