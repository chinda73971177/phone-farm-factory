import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, HostStats, Phone } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ErrorBanner, StatusBadge } from "../components/ui";

const POLL_MS = 2500;

/** Cuttlefish device id used by operator client.html / WebSocket signaling. */
function resolveWebrtcDeviceId(phone: Phone | null): string | null {
  if (!phone) return null;
  const meta = phone.meta || {};
  if (typeof meta.webrtc_device_id === "string" && meta.webrtc_device_id) {
    return meta.webrtc_device_id;
  }
  const group = typeof meta.cvd_group === "string" ? meta.cvd_group : null;
  const instance = typeof meta.cvd_instance === "string" ? meta.cvd_instance : null;
  const port = phone.adb_port;
  if (group && instance && typeof port === "number" && port >= 6520) {
    const num = port - 6519; // 6520→1, 6523→4, …
    return `${group}-${instance}-${num}`;
  }
  return null;
}

/**
 * Console must be the Cuttlefish client itself (top-level), not an iframe.
 * Touch / keyboard capture break inside iframes and show "false touch rejected".
 */
export function PhoneConsolePage() {
  const { id } = useParams();
  const { token } = useAuth();
  const [phone, setPhone] = useState<Phone | null>(null);
  const [host, setHost] = useState<HostStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);

  const refresh = useCallback(async () => {
    if (!token || !id) return;
    try {
      const [p, h] = await Promise.all([api.phone(token, id), api.host(token)]);
      setPhone(p);
      setHost(h);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load phone");
      setPhone(null);
    } finally {
      setLoading(false);
    }
  }, [token, id]);

  useEffect(() => {
    setLoading(true);
    refresh();
    const timer = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const status = phone?.status || "unknown";
  const isRunning = status === "running" || status === "booting";
  const cuttlefishReady = host?.cuttlefish === true;
  const deviceId = useMemo(() => resolveWebrtcDeviceId(phone), [phone]);
  // Root /devices/... path (nginx → operator :1080). Must NOT use /android/ prefix —
  // client builds ws://host/devices/{id}/connect from location.host.
  const webrtcUrl = deviceId ? `/devices/${encodeURIComponent(deviceId)}/files/client.html` : null;
  const webrtcReady =
    isRunning && cuttlefishReady && Boolean(webrtcUrl) && Boolean(phone?.webrtc_port || status === "running");

  useEffect(() => {
    if (!webrtcReady || !webrtcUrl || redirecting) return;
    setRedirecting(true);
    // Warm multiple endpoints so client.html / signaling connect faster.
    const warm = [
      "/infra_config",
      "/devices",
      webrtcUrl,
      deviceId ? `/devices/${encodeURIComponent(deviceId)}/files/` : null,
    ].filter(Boolean) as string[];
    for (const href of warm) {
      const link = document.createElement("link");
      link.rel = "prefetch";
      link.href = href;
      document.head.appendChild(link);
      void fetch(href, { credentials: "same-origin" }).catch(() => undefined);
    }
    // Full navigation — top-level client.html receives mouse/touch correctly.
    window.location.replace(webrtcUrl);
  }, [webrtcReady, webrtcUrl, redirecting, deviceId]);

  let title = "Opening phone…";
  let body = "Connecting to the live Android display.";

  if (loading) {
    title = "Loading…";
    body = "Fetching phone status.";
  } else if (!phone) {
    title = "Phone not found";
    body = "This phone may have been deleted, or you may not have access.";
  } else if (!cuttlefishReady) {
    title = "Cuttlefish not installed";
    body = "Install Cuttlefish host packages and a real AOSP CF image first.";
  } else if (status === "creating" || status === "starting") {
    title = "Starting Android…";
    body = "Provisioning the virtual device.";
  } else if (!isRunning) {
    title = `Phone is ${status}`;
    body = "Start the phone, then open Console again.";
  } else if (!webrtcUrl) {
    title = "Waiting for device id…";
    body = "ADB/WebRTC registration is not ready yet.";
  } else if (redirecting) {
    title = "Opening phone…";
    body = "Loading the Android screen.";
  }

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 text-center">
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {phone && <StatusBadge status={status} />}
      <h1 className="font-display text-2xl font-semibold text-ink-900 dark:text-white">{title}</h1>
      <p className="max-w-md text-sm text-ink-555">{body}</p>
      {phone?.error && <p className="max-w-md text-sm text-red-500">{phone.error}</p>}
      {!isRunning && phone && token && id && (
        <button
          type="button"
          className="btn-primary"
          onClick={async () => {
            try {
              const updated = await api.startPhone(token, id);
              setPhone(updated);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Start failed");
            }
          }}
        >
          Start phone
        </button>
      )}
      <Link to="/phones" className="text-sm font-medium text-accent-500 hover:underline">
        Back to phones
      </Link>
    </div>
  );
}
