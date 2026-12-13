import { useEffect, useRef, useState } from "react";
import { api, fetchPhoneScreenshot, Phone } from "../lib/api";
import { useAuth } from "../lib/auth";

function isActiveStatus(status: string): boolean {
  const key = status.toLowerCase();
  return key === "running" || key === "booting";
}

export function PhoneViewer({
  phone,
  mobile,
  previewMs = 1200,
  powerBusy,
  onClose,
  onPower,
  onPhoneUpdate,
}: {
  phone: Phone;
  mobile: boolean;
  previewMs?: number;
  powerBusy?: boolean;
  onClose: () => void;
  onPower: () => void;
  onPhoneUpdate?: (p: Phone) => void;
}) {
  const { token } = useAuth();
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const online = isActiveStatus(phone.status);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  function toDevice(clientX: number, clientY: number) {
    const el = frameRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const w = phone.width || 480;
    const h = phone.height || 854;
    const x = Math.max(0, Math.min(w, Math.round(((clientX - rect.left) / rect.width) * w)));
    const y = Math.max(0, Math.min(h, Math.round(((clientY - rect.top) / rect.height) * h)));
    return { x, y };
  }

  async function send(action: Record<string, unknown>) {
    if (!token || !online) {
      setMsg(online ? null : "Start the phone to control it");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await api.phoneInput(token, phone.id, action);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Input failed");
    } finally {
      setBusy(false);
    }
  }

  function openFullConsole() {
    window.open(`/phones/${phone.id}/console`, "_blank", "noopener,noreferrer");
  }

  const shell = (
    <div
      className={
        mobile
          ? "flex h-[100dvh] w-full flex-col bg-ztc-bg"
          : "flex max-h-[min(92dvh,900px)] w-[min(420px,92vw)] flex-col overflow-hidden rounded-xl border border-ztc-border bg-white shadow-[0_20px_60px_rgba(0,0,0,0.25)]"
      }
      role="dialog"
      aria-modal="true"
      aria-label={`${phone.name} console`}
    >
      <header className="flex items-center gap-2 border-b border-ztc-border bg-white px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold text-ztc-text">{phone.name}</div>
          <div className="truncate text-[11px] text-ztc-muted">
            {phone.status}
            {phone.adb_serial ? ` · ${phone.adb_serial}` : ""}
          </div>
        </div>
        <button type="button" className="btn-ghost min-h-10 px-3" onClick={onClose}>
          Close
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center bg-ztc-elev p-3">
        <div
          ref={frameRef}
          className={[
            "relative w-full max-w-[360px] touch-none overflow-hidden rounded-md bg-black shadow-card",
            online ? "cursor-crosshair" : "",
            busy ? "opacity-80" : "",
          ].join(" ")}
          style={{
            aspectRatio: `${phone.width || 480} / ${phone.height || 854}`,
            maxHeight: mobile ? "min(70dvh, 640px)" : "min(62dvh, 620px)",
          }}
          onPointerDown={(e) => {
            if (!online) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            const pt = toDevice(e.clientX, e.clientY);
            if (pt) drag.current = pt;
          }}
          onPointerUp={(e) => {
            const start = drag.current;
            drag.current = null;
            const end = toDevice(e.clientX, e.clientY);
            if (!start || !end || busy || !online) return;
            const dist = Math.hypot(end.x - start.x, end.y - start.y);
            if (dist < 12) void send({ type: "tap", x: end.x, y: end.y });
            else
              void send({
                type: "swipe",
                x1: start.x,
                y1: start.y,
                x2: end.x,
                y2: end.y,
                duration_ms: 200,
              });
          }}
        >
          <LiveScreen phoneId={phone.id} online={online} previewMs={previewMs} />
          {online && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-2 py-1.5 text-[10px] text-white">
              Tap / swipe to control
            </div>
          )}
        </div>
        {msg && <p className="mt-2 max-w-sm text-center text-[12px] text-ztc-red">{msg}</p>}
      </div>

      <div className="space-y-2 border-t border-ztc-border bg-white px-3 py-3" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <div className="grid grid-cols-3 gap-2">
          <Ctrl disabled={!online || busy} onClick={() => void send({ type: "home" })}>
            Home
          </Ctrl>
          <Ctrl disabled={!online || busy} onClick={() => void send({ type: "back" })}>
            Back
          </Ctrl>
          <Ctrl disabled={!online || busy} onClick={() => void send({ type: "unlock" })}>
            Unlock
          </Ctrl>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Ctrl disabled={powerBusy} onClick={onPower}>
            {powerBusy ? "…" : online ? "Stop" : "Start"}
          </Ctrl>
          <button
            type="button"
            className="min-h-11 rounded-md bg-ztc-blue px-3 text-[13px] font-medium text-white disabled:opacity-40"
            disabled={!online}
            onClick={openFullConsole}
          >
            Open in new tab
          </button>
        </div>
        <p className="text-center text-[11px] text-ztc-muted">
          New tab opens the full live console (touch, keyboard, all device controls).
        </p>
        {onPhoneUpdate && token && (
          <button
            type="button"
            className="btn-ghost mx-auto block text-[12px]"
            onClick={() => {
              void api.phone(token, phone.id).then(onPhoneUpdate).catch(() => undefined);
            }}
          >
            Refresh status
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[60] flex items-stretch justify-center md:items-center md:p-4">
      <button
        type="button"
        aria-label="Close overlay"
        className="absolute inset-0 bg-black/45"
        onClick={onClose}
      />
      <div className="relative z-[61] w-full md:w-auto">{shell}</div>
    </div>
  );
}

function Ctrl({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="min-h-11 rounded-md border border-ztc-border bg-white text-[13px] font-medium text-ztc-text active:bg-ztc-elev disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function LiveScreen({
  phoneId,
  online,
  previewMs,
}: {
  phoneId: string;
  online: boolean;
  previewMs: number;
}) {
  const { token } = useAuth();
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!online || !token) {
      setSrc((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setFailed(false);
      return;
    }
    let cancelled = false;
    let current: string | null = null;
    let timer: number | undefined;

    async function tick() {
      try {
        const next = await fetchPhoneScreenshot(token!, phoneId);
        if (cancelled) {
          URL.revokeObjectURL(next);
          return;
        }
        setSrc((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return next;
        });
        current = next;
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) timer = window.setTimeout(tick, previewMs);
      }
    }

    void tick();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      if (current) URL.revokeObjectURL(current);
      setSrc((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [phoneId, online, token, previewMs]);

  return (
    <div className="relative h-full w-full bg-black">
      {online && src ? (
        <img src={src} alt="" className="h-full w-full object-contain object-top" draggable={false} />
      ) : (
        <div className="flex h-full min-h-[200px] items-center justify-center bg-ztc-elev text-[13px] text-ztc-muted">
          {!online ? "Phone is off — tap Start" : failed ? "No signal" : "Loading…"}
        </div>
      )}
    </div>
  );
}
