import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, fetchPhoneScreenshot, Phone } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ErrorBanner } from "../components/ui";
import { PhoneViewer } from "../components/PhoneViewer";

const POLL_MS = 5000;

type Filter = "all" | "running" | "stopped";

function isActiveStatus(status: string): boolean {
  const key = status.toLowerCase();
  return key === "running" || key === "booting";
}

function useIsMobile(breakpoint = 768) {
  const [mobile, setMobile] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia(`(max-width: ${breakpoint - 1}px)`).matches : false,
  );
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const onChange = () => setMobile(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [breakpoint]);
  return mobile;
}

export function PhonesPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const apkRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();
  const [phones, setPhones] = useState<Phone[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [inputBusy, setInputBusy] = useState(false);
  const [installBusy, setInstallBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [tileWidth, setTileWidth] = useState(140);
  const [previewMs, setPreviewMs] = useState(2500);
  const [masterMode, setMasterMode] = useState(true);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const list = await api.phones(token);
      setPhones(list);
      setError(null);
      setSelectedIds((prev) => {
        const next = new Set([...prev].filter((id) => list.some((p) => p.id === id)));
        if (next.size === 0) {
          const firstLive = list.find((p) => isActiveStatus(p.status));
          if (firstLive) next.add(firstLive.id);
          else if (list[0]) next.add(list[0].id);
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load phones");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    setLoading(true);
    refresh();
    const id = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(id);
  }, [refresh]);

  // Fit ~2–3 tiles across on narrow screens when the user hasn't customized size much.
  useEffect(() => {
    if (!isMobile) return;
    const el = gridRef.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth;
      if (w < 80) return;
      const cols = w < 360 ? 2 : 3;
      const gap = 8;
      const next = Math.max(96, Math.floor((w - gap * (cols - 1)) / cols));
      setTileWidth((prev) => (Math.abs(prev - next) > 8 ? next : prev));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isMobile]);

  const filtered = useMemo(() => {
    if (filter === "running") return phones.filter((p) => isActiveStatus(p.status));
    if (filter === "stopped") return phones.filter((p) => !isActiveStatus(p.status));
    return phones;
  }, [phones, filter]);

  const selected = useMemo(
    () => phones.filter((p) => selectedIds.has(p.id)),
    [phones, selectedIds],
  );
  const selectedLive = useMemo(
    () => selected.filter((p) => isActiveStatus(p.status)),
    [selected],
  );
  const master = selectedLive[0] ?? null;
  const running = phones.filter((p) => isActiveStatus(p.status)).length;
  const viewingPhone = useMemo(
    () => (viewingId ? phones.find((p) => p.id === viewingId) ?? null : null),
    [phones, viewingId],
  );

  function openPhone(phone: Phone, e?: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean }) {
    if (e?.ctrlKey || e?.metaKey || e?.shiftKey) {
      toggleSelect(phone.id, true);
      return;
    }
    setSelectedIds(new Set([phone.id]));
    setViewingId(phone.id);
  }
  const selectedStopped = useMemo(
    () => selected.filter((p) => !isActiveStatus(p.status) && p.status !== "creating" && p.status !== "deleting"),
    [selected],
  );
  const stoppedPhones = useMemo(
    () => phones.filter((p) => !isActiveStatus(p.status) && p.status !== "creating" && p.status !== "deleting"),
    [phones],
  );

  function toggleSelect(id: string, additive: boolean) {
    setSelectedIds((prev) => {
      if (additive) {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next.size ? next : new Set([id]);
      }
      return new Set([id]);
    });
  }

  function selectAll() {
    setSelectedIds(new Set(phones.map((p) => p.id)));
  }

  function selectAllLive() {
    setSelectedIds(new Set(phones.filter((p) => isActiveStatus(p.status)).map((p) => p.id)));
  }

  function selectByIndex(index: number) {
    const phone = filtered[index];
    if (!phone) return;
    toggleSelect(phone.id, true);
  }

  function markBusy(ids: string[], on: boolean) {
    setBusyIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  async function act(id: string, action: "start" | "stop" | "delete") {
    if (!token) return;
    markBusy([id], true);
    try {
      if (action === "start") await api.startPhone(token, id);
      if (action === "stop") await api.stopPhone(token, id);
      if (action === "delete") {
        await api.deletePhone(token, id);
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : `${action} failed`);
    } finally {
      markBusy([id], false);
    }
  }

  async function togglePower(phone: Phone) {
    if (busyIds.has(phone.id) || bulkBusy) return;
    if (isActiveStatus(phone.status)) await act(phone.id, "stop");
    else await act(phone.id, "start");
  }

  async function actMany(list: Phone[], action: "start" | "stop") {
    if (!token || !list.length) {
      setError(action === "start" ? "No phones to start" : "No phones to stop");
      return;
    }
    setBulkBusy(true);
    setError(null);
    setStatusMsg(`${action === "start" ? "Starting" : "Stopping"} ${list.length} phone${list.length === 1 ? "" : "s"}…`);
    const ids = list.map((p) => p.id);
    markBusy(ids, true);
    try {
      const results = await Promise.allSettled(
        list.map((p) =>
          action === "start" ? api.startPhone(token, p.id) : api.stopPhone(token, p.id),
        ),
      );
      const failed = results
        .map((r, i) =>
          r.status === "rejected"
            ? `${list[i].name}: ${r.reason instanceof Error ? r.reason.message : "failed"}`
            : null,
        )
        .filter(Boolean) as string[];
      await refresh();
      if (failed.length) {
        setError(failed.join("; "));
        setStatusMsg(null);
      } else {
        setStatusMsg(
          `${action === "start" ? "Started" : "Stopped"} ${list.length} phone${list.length === 1 ? "" : "s"}`,
        );
      }
    } finally {
      markBusy(ids, false);
      setBulkBusy(false);
    }
  }

  async function broadcast(
    action: Record<string, unknown>,
    opts?: { source_width?: number; source_height?: number; targets?: Phone[] },
  ) {
    if (!token) return;
    const list = opts?.targets ?? selectedLive;
    if (!list.length) {
      setError("Select at least one running phone");
      return;
    }
    setInputBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.broadcastInput(token, {
        phone_ids: list.map((p) => p.id),
        action,
        source_width: opts?.source_width,
        source_height: opts?.source_height,
      });
      if (!res.ok) {
        setError(res.errors.map((e) => `${e.name}: ${e.error}`).join("; "));
      } else {
        setStatusMsg(`Sent to ${res.results.length} phone${res.results.length === 1 ? "" : "s"}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Broadcast failed");
    } finally {
      setInputBusy(false);
    }
  }

  async function onInstallApk(file: File | null) {
    if (!token || !file) return;
    const list = selectedLive;
    if (!list.length) {
      setError("Select running phones to install on");
      return;
    }
    setInstallBusy(true);
    setError(null);
    setStatusMsg(`Installing ${file.name} on ${list.length} phones…`);
    try {
      const res = await api.broadcastInstall(
        token,
        list.map((p) => p.id),
        file,
      );
      if (!res.ok) {
        setError(res.errors.map((e) => `${e.name}: ${e.error}`).join("; "));
        setStatusMsg(null);
      } else {
        setStatusMsg(`Installed on ${res.results.length} phone${res.results.length === 1 ? "" : "s"}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Install failed");
      setStatusMsg(null);
    } finally {
      setInstallBusy(false);
      if (apkRef.current) apkRef.current.value = "";
    }
  }

  const controls = (
    <ControlsPanel
      running={running}
      total={phones.length}
      selectedCount={selected.length}
      selectedStartable={selectedStopped.length}
      selectedLiveCount={selectedLive.length}
      stoppedCount={stoppedPhones.length}
      filtered={filtered}
      selectedIds={selectedIds}
      masterMode={masterMode}
      setMasterMode={setMasterMode}
      inputBusy={inputBusy}
      installBusy={installBusy}
      bulkBusy={bulkBusy}
      master={master}
      selectedLive={selectedLive}
      busyIds={busyIds}
      tileWidth={tileWidth}
      setTileWidth={setTileWidth}
      previewMs={previewMs}
      setPreviewMs={setPreviewMs}
      filter={filter}
      setFilter={setFilter}
      apkRef={apkRef}
      onBroadcast={broadcast}
      onInstall={() => apkRef.current?.click()}
      onRefresh={() => void refresh()}
      onSelectAll={selectAll}
      onSelectAllLive={selectAllLive}
      onSelectByIndex={selectByIndex}
      onStartAll={() => void actMany(stoppedPhones, "start")}
      onStopAll={() => void actMany(phones.filter((p) => isActiveStatus(p.status)), "stop")}
      onStartSelected={() => void actMany(selectedStopped, "start")}
      onStopSelected={() => void actMany(selectedLive, "stop")}
      onOpenMaster={() => master && navigate(`/phones/${master.id}/console`)}
      onStopMaster={() => master && void act(master.id, "stop")}
      onDeleteMaster={() => master && void act(master.id, "delete")}
      onFile={(f) => void onInstallApk(f)}
    />
  );

  return (
    <div className="-mx-3 -mb-3 flex min-h-[calc(100dvh-7.5rem)] flex-col bg-ztc-bg sm:-mx-4 md:min-h-[calc(100dvh-3rem)] md:-m-4 lg:-m-6">
      <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        <section className="min-w-0 flex-1 overflow-auto p-3 pb-24 md:pb-3">
          {error && (
            <div className="mb-3">
              <ErrorBanner>{error}</ErrorBanner>
            </div>
          )}
          {statusMsg && !error && (
            <div className="mb-3 rounded border border-ztc-border bg-white px-3 py-2 text-[12px] text-ztc-text">
              {statusMsg}
            </div>
          )}

          {masterMode && master && (
            <MasterPad
              phone={master}
              followerCount={Math.max(0, selectedLive.length - 1)}
              previewMs={previewMs}
              busy={inputBusy}
              onTap={(x, y) =>
                broadcast(
                  { type: "tap", x, y },
                  { source_width: master.width, source_height: master.height },
                )
              }
              onSwipe={(x1, y1, x2, y2) =>
                broadcast(
                  { type: "swipe", x1, y1, x2, y2, duration_ms: 200 },
                  { source_width: master.width, source_height: master.height },
                )
              }
            />
          )}

          <div ref={gridRef}>
            {phones.length ? (
              <div
                className="grid justify-start gap-2"
                style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${Math.min(tileWidth, 160)}px, ${tileWidth}px))` }}
              >
                {filtered.map((p, idx) => (
                  <FarmTile
                    key={p.id}
                    phone={p}
                    index={idx + 1}
                    selected={selectedIds.has(p.id)}
                    isMaster={masterMode && master?.id === p.id}
                    busy={busyIds.has(p.id) || bulkBusy}
                    tileWidth={tileWidth}
                    previewMs={previewMs}
                    onSelect={(e) => openPhone(p, e)}
                    onTogglePower={() => void togglePower(p)}
                    onOpenFull={() => window.open(`/phones/${p.id}/console`, "_blank", "noopener,noreferrer")}
                  />
                ))}
              </div>
            ) : loading ? (
              <p className="p-8 text-[13px] text-ztc-muted">Loading phones…</p>
            ) : (
              <div className="flex h-40 flex-col items-center justify-center gap-3">
                <p className="text-[14px] text-ztc-text">No phones</p>
                <Link to="/phones/create" className="btn-primary min-h-10 px-4">
                  New phone
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* Desktop / tablet side panel */}
        <aside className="hidden w-[260px] shrink-0 flex-col border-l border-ztc-border bg-white md:flex">
          {controls}
        </aside>
      </div>

      {viewingPhone && (
        <PhoneViewer
          phone={viewingPhone}
          mobile={isMobile}
          previewMs={Math.min(previewMs, 1500)}
          powerBusy={busyIds.has(viewingPhone.id) || bulkBusy}
          onClose={() => setViewingId(null)}
          onPower={() => void togglePower(viewingPhone)}
          onPhoneUpdate={(p) => {
            setPhones((prev) => prev.map((x) => (x.id === p.id ? p : x)));
          }}
        />
      )}

      {/* Mobile sticky control bar + sheet */}
      <div className="fixed inset-x-0 bottom-0 z-40 md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        {controlsOpen && (
          <button
            type="button"
            aria-label="Close controls"
            className="absolute inset-x-0 bottom-full h-[100dvh] bg-black/30"
            onClick={() => setControlsOpen(false)}
          />
        )}
        <div
          className={[
            "border-t border-ztc-border bg-white shadow-[0_-4px_24px_rgba(0,0,0,0.08)] transition-[max-height] duration-200 ease-out",
            controlsOpen ? "max-h-[70dvh]" : "max-h-[4.5rem]",
          ].join(" ")}
        >
          <div className="flex items-center gap-2 px-3 py-2">
            <button
              type="button"
              className="flex min-h-11 min-w-0 flex-1 items-center justify-between rounded-lg border border-ztc-border bg-ztc-elev px-3 text-left"
              onClick={() => setControlsOpen((v) => !v)}
              aria-expanded={controlsOpen}
            >
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold text-ztc-text">
                  {running}/{phones.length} online · {selected.length} selected
                </span>
                <span className="block truncate text-[11px] text-ztc-muted">
                  {controlsOpen ? "Tap to collapse" : "Start · stop · controls"}
                </span>
              </span>
              <span className="ml-2 shrink-0 text-[12px] font-medium text-ztc-blue">
                {controlsOpen ? "Close" : "Open"}
              </span>
            </button>
            <button
              type="button"
              disabled={bulkBusy || stoppedPhones.length === 0}
              onClick={() => void actMany(stoppedPhones, "start")}
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-ztc-green px-3 text-[13px] font-medium text-white disabled:opacity-40"
            >
              Start all
            </button>
            <Link
              to="/phones/create"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-ztc-blue px-3 text-[13px] font-medium text-white"
            >
              New
            </Link>
          </div>
          {controlsOpen && (
            <div className="max-h-[calc(70dvh-4.5rem)] overflow-auto border-t border-ztc-border">
              {controls}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ControlsPanel({
  running,
  total,
  selectedCount,
  selectedStartable,
  selectedLiveCount,
  stoppedCount,
  filtered,
  selectedIds,
  masterMode,
  setMasterMode,
  inputBusy,
  installBusy,
  bulkBusy,
  master,
  selectedLive,
  busyIds,
  tileWidth,
  setTileWidth,
  previewMs,
  setPreviewMs,
  filter,
  setFilter,
  apkRef,
  onBroadcast,
  onInstall,
  onRefresh,
  onSelectAll,
  onSelectAllLive,
  onSelectByIndex,
  onStartAll,
  onStopAll,
  onStartSelected,
  onStopSelected,
  onOpenMaster,
  onStopMaster,
  onDeleteMaster,
  onFile,
}: {
  running: number;
  total: number;
  selectedCount: number;
  selectedStartable: number;
  selectedLiveCount: number;
  stoppedCount: number;
  filtered: Phone[];
  selectedIds: Set<string>;
  masterMode: boolean;
  setMasterMode: (v: boolean) => void;
  inputBusy: boolean;
  installBusy: boolean;
  bulkBusy: boolean;
  master: Phone | null;
  selectedLive: Phone[];
  busyIds: Set<string>;
  tileWidth: number;
  setTileWidth: (n: number) => void;
  previewMs: number;
  setPreviewMs: (n: number) => void;
  filter: Filter;
  setFilter: (f: Filter) => void;
  apkRef: React.RefObject<HTMLInputElement | null>;
  onBroadcast: (action: Record<string, unknown>) => void;
  onInstall: () => void;
  onRefresh: () => void;
  onSelectAll: () => void;
  onSelectAllLive: () => void;
  onSelectByIndex: (index: number) => void;
  onStartAll: () => void;
  onStopAll: () => void;
  onStartSelected: () => void;
  onStopSelected: () => void;
  onOpenMaster: () => void;
  onStopMaster: () => void;
  onDeleteMaster: () => void;
  onFile: (f: File | null) => void;
}) {
  return (
    <>
      <div className="hidden border-b border-ztc-border px-3 py-3 md:block">
        <div className="text-[14px] font-semibold text-ztc-text">Phone Farm</div>
        <div className="mt-0.5 text-[12px] text-ztc-muted">
          {running}/{total} online · {selectedCount} selected
        </div>
      </div>

      <div className="space-y-3 overflow-auto px-3 py-3">
        <div>
          <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-ztc-muted">
            Power
          </div>
          <div className="grid grid-cols-2 gap-2">
            <CtrlBtn disabled={bulkBusy || stoppedCount === 0} onClick={onStartAll}>
              Start all ({stoppedCount})
            </CtrlBtn>
            <CtrlBtn disabled={bulkBusy || running === 0} onClick={onStopAll}>
              Stop all ({running})
            </CtrlBtn>
            <CtrlBtn disabled={bulkBusy || selectedStartable === 0} onClick={onStartSelected}>
              Start selected ({selectedStartable})
            </CtrlBtn>
            <CtrlBtn disabled={bulkBusy || selectedLiveCount === 0} onClick={onStopSelected}>
              Stop selected ({selectedLiveCount})
            </CtrlBtn>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <div className="text-[11px] font-medium uppercase tracking-wider text-ztc-muted">
              Select by number
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                className="rounded border border-ztc-border px-2 py-0.5 text-[10px] text-ztc-muted"
                onClick={onSelectAll}
              >
                All
              </button>
              <button
                type="button"
                className="rounded border border-ztc-border px-2 py-0.5 text-[10px] text-ztc-muted"
                onClick={onSelectAllLive}
              >
                Live
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {filtered.map((p, idx) => {
              const on = selectedIds.has(p.id);
              const live = isActiveStatus(p.status);
              return (
                <button
                  key={p.id}
                  type="button"
                  title={p.name}
                  onClick={() => onSelectByIndex(idx)}
                  className={[
                    "inline-flex h-9 min-w-9 items-center justify-center rounded border px-2 text-[12px] font-semibold tabular-nums",
                    on
                      ? "border-ztc-blue bg-blue-50 text-ztc-blue"
                      : "border-ztc-border bg-white text-ztc-text",
                    live ? "ring-1 ring-ztc-green/40" : "",
                  ].join(" ")}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-ztc-muted">
            Tap numbers to select, then Start selected — or tap Start/Stop on a phone.
          </p>
        </div>

        <label className="flex min-h-12 cursor-pointer items-center justify-between rounded border border-ztc-border bg-ztc-elev px-3 py-2">
          <div>
            <div className="text-[13px] font-medium text-ztc-text">Master control</div>
            <div className="text-[11px] text-ztc-muted">One phone drives all selected</div>
          </div>
          <input
            type="checkbox"
            checked={masterMode}
            onChange={(e) => setMasterMode(e.target.checked)}
            className="h-5 w-5 accent-ztc-blue"
          />
        </label>

        <div className="grid grid-cols-3 gap-2">
          <CtrlBtn disabled={inputBusy} onClick={() => onBroadcast({ type: "home" })}>
            Home
          </CtrlBtn>
          <CtrlBtn disabled={inputBusy} onClick={() => onBroadcast({ type: "back" })}>
            Back
          </CtrlBtn>
          <CtrlBtn disabled={inputBusy} onClick={() => onBroadcast({ type: "unlock" })}>
            Unlock
          </CtrlBtn>
          <CtrlBtn disabled={!master} onClick={onOpenMaster}>
            Open
          </CtrlBtn>
          <CtrlBtn onClick={onRefresh}>Refresh</CtrlBtn>
          <CtrlBtn onClick={onSelectAllLive}>All live</CtrlBtn>
        </div>

        <div>
          <input
            ref={apkRef}
            type="file"
            accept=".apk,application/vnd.android.package-archive"
            className="hidden"
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
          />
          <CtrlBtn disabled={installBusy || selectedLive.length === 0} onClick={onInstall}>
            {installBusy ? "Installing…" : `Install APK (${selectedLive.length})`}
          </CtrlBtn>
          <p className="mt-1 text-[11px] leading-snug text-ztc-muted">
            Installs the same APK on every selected running phone.
          </p>
        </div>

        <div>
          <label className="flex items-center justify-between text-[12px] text-ztc-muted">
            <span>Screen size</span>
            <span className="tabular-nums text-ztc-text">{tileWidth}px</span>
          </label>
          <input
            type="range"
            min={96}
            max={220}
            value={tileWidth}
            onChange={(e) => setTileWidth(Number(e.target.value))}
            className="mt-2 h-8 w-full accent-ztc-blue"
          />
        </div>

        <div>
          <label className="flex items-center justify-between text-[12px] text-ztc-muted">
            <span>Preview rate</span>
            <span className="tabular-nums text-ztc-text">{(1000 / previewMs).toFixed(1)} fps</span>
          </label>
          <input
            type="range"
            min={800}
            max={5000}
            step={200}
            value={previewMs}
            onChange={(e) => setPreviewMs(Number(e.target.value))}
            className="mt-2 h-8 w-full accent-ztc-blue"
          />
        </div>

        <div>
          <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-ztc-muted">
            Filter
          </div>
          <div className="flex gap-1.5">
            {(["all", "running", "stopped"] as Filter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={[
                  "min-h-10 flex-1 rounded border px-2 text-[12px] capitalize",
                  filter === f
                    ? "border-ztc-blue bg-blue-50 text-ztc-blue"
                    : "border-ztc-border text-ztc-muted",
                ].join(" ")}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {master && (
          <div className="rounded border border-ztc-border bg-ztc-elev p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="truncate text-[13px] font-medium text-ztc-text">
                {masterMode ? "Master · " : ""}
                {master.name}
              </div>
              <span className="text-[11px] text-ztc-green">running</span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-ztc-muted">
              {master.adb_serial || "no adb"}
            </div>
            {masterMode && selectedLive.length > 1 && (
              <p className="mt-1 text-[11px] text-ztc-muted">
                +{selectedLive.length - 1} follower
                {selectedLive.length - 1 === 1 ? "" : "s"}
              </p>
            )}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <CtrlBtn disabled={busyIds.has(master.id)} onClick={onStopMaster}>
                Stop
              </CtrlBtn>
              <CtrlBtn danger disabled={busyIds.has(master.id)} onClick={onDeleteMaster}>
                Delete
              </CtrlBtn>
            </div>
          </div>
        )}

        <Link
          to="/phones/create"
          className="hidden min-h-10 w-full items-center justify-center rounded border border-ztc-border text-[13px] font-medium text-ztc-text hover:bg-ztc-elev md:flex"
        >
          New phone
        </Link>
      </div>
    </>
  );
}

function MasterPad({
  phone,
  followerCount,
  previewMs,
  busy,
  onTap,
  onSwipe,
}: {
  phone: Phone;
  followerCount: number;
  previewMs: number;
  busy: boolean;
  onTap: (x: number, y: number) => void;
  onSwipe: (x1: number, y1: number, x2: number, y2: number) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [padW, setPadW] = useState(180);

  useEffect(() => {
    const el = frameRef.current?.parentElement;
    if (!el) return;
    const update = () => {
      const avail = el.clientWidth;
      // On narrow screens use most of the card width; desktop keeps ~180.
      setPadW(avail < 420 ? Math.min(220, Math.max(140, avail - 24)) : 180);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  function toDevice(clientX: number, clientY: number) {
    const el = frameRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(phone.width, Math.round(((clientX - rect.left) / rect.width) * phone.width)));
    const y = Math.max(0, Math.min(phone.height, Math.round(((clientY - rect.top) / rect.height) * phone.height)));
    return { x, y };
  }

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-lg border border-ztc-border bg-white p-3 shadow-card sm:flex-row sm:gap-4">
      <div
        ref={frameRef}
        className={[
          "relative mx-auto shrink-0 touch-none cursor-crosshair overflow-hidden rounded-sm bg-black ring-2 ring-ztc-blue sm:mx-0",
          busy ? "opacity-70" : "",
        ].join(" ")}
        style={{ width: padW, height: Math.round(padW * (phone.height / phone.width || 16 / 9)) }}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          const pt = toDevice(e.clientX, e.clientY);
          if (pt) drag.current = pt;
        }}
        onPointerUp={(e) => {
          const start = drag.current;
          drag.current = null;
          const end = toDevice(e.clientX, e.clientY);
          if (!start || !end || busy) return;
          const dist = Math.hypot(end.x - start.x, end.y - start.y);
          if (dist < 12) onTap(end.x, end.y);
          else onSwipe(start.x, start.y, end.x, end.y);
        }}
      >
        <Screen phoneId={phone.id} online previewMs={previewMs} fill />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 py-1.5 text-[10px] text-white">
          Master · tap / swipe → {followerCount + 1} phone
          {followerCount + 1 === 1 ? "" : "s"}
        </div>
      </div>
      <div className="min-w-0 flex-1 py-0 sm:py-1">
        <div className="text-[13px] font-medium text-ztc-text">{phone.name}</div>
        <p className="mt-1 text-[12px] leading-relaxed text-ztc-muted">
          Tap or swipe the master screen. The same gesture is sent to every selected running phone.
        </p>
      </div>
    </div>
  );
}

function CtrlBtn({
  children,
  onClick,
  disabled,
  danger,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={[
        "min-h-10 w-full rounded border text-[12px] font-medium transition disabled:opacity-40",
        danger
          ? "border-red-300 bg-white text-ztc-red active:bg-red-50"
          : "border-ztc-border bg-white text-ztc-text active:bg-ztc-elev",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function FarmTile({
  phone,
  index,
  selected,
  isMaster,
  busy,
  tileWidth,
  previewMs,
  onSelect,
  onTogglePower,
  onOpenFull,
}: {
  phone: Phone;
  index: number;
  selected: boolean;
  isMaster: boolean;
  busy: boolean;
  tileWidth: number;
  previewMs: number;
  onSelect: (e: React.MouseEvent) => void;
  onTogglePower: () => void;
  onOpenFull: () => void;
}) {
  const online = isActiveStatus(phone.status);
  const ratio = phone.width > 0 && phone.height > 0 ? phone.height / phone.width : 16 / 9;
  const tileHeight = Math.round(tileWidth * ratio);
  const powerLabel = busy ? "…" : online ? "Stop" : "Start";

  return (
    <div
      style={{ width: tileWidth }}
      className={[
        "group relative touch-manipulation overflow-hidden rounded border bg-white text-left shadow-card",
        isMaster
          ? "border-ztc-blue ring-2 ring-ztc-blue"
          : selected
            ? "border-ztc-text ring-2 ring-ztc-text/30"
            : "border-ztc-border",
      ].join(" ")}
    >
      <button
        type="button"
        onClick={onSelect}
        onDoubleClick={onOpenFull}
        title="Open phone · Ctrl-click to multi-select"
        className="block w-full text-left outline-none"
      >
        <div className="absolute left-1 top-1 z-10 rounded bg-white/90 px-1 py-0.5 font-mono text-[10px] text-ztc-text shadow-sm">
          {index}
        </div>
        {isMaster && (
          <div className="absolute right-1 top-1 z-10 rounded bg-ztc-blue px-1 py-0.5 text-[9px] font-semibold uppercase text-white">
            master
          </div>
        )}
        {!isMaster && online && (
          <div className="absolute right-1 top-1 z-10 rounded bg-ztc-green px-1 py-0.5 text-[9px] font-medium uppercase text-white">
            live
          </div>
        )}
        <div style={{ width: tileWidth, height: tileHeight }}>
          <Screen phoneId={phone.id} online={online} previewMs={previewMs} fill />
        </div>
        <div className="truncate border-t border-ztc-border bg-white px-1.5 py-1 text-[11px] text-ztc-text">
          {phone.name}
        </div>
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={(e) => {
          e.stopPropagation();
          onTogglePower();
        }}
        className={[
          "flex min-h-9 w-full items-center justify-center border-t text-[11px] font-semibold disabled:opacity-50",
          online
            ? "border-red-200 bg-red-50 text-ztc-red"
            : "border-green-200 bg-green-50 text-ztc-green",
        ].join(" ")}
      >
        {powerLabel}
      </button>
    </div>
  );
}

function useLivePreview(phoneId: string, online: boolean, previewMs: number) {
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

  return { src, failed };
}

function Screen({
  phoneId,
  online,
  previewMs,
  fill,
}: {
  phoneId: string;
  online: boolean;
  previewMs: number;
  fill?: boolean;
}) {
  const { src, failed } = useLivePreview(phoneId, online, previewMs);

  return (
    <div className={fill ? "relative h-full w-full bg-black" : "relative bg-black"}>
      {online && src ? (
        <img src={src} alt="" className="h-full w-full object-cover object-top" draggable={false} />
      ) : (
        <div className="flex h-full min-h-[80px] items-center justify-center bg-ztc-elev text-[11px] text-ztc-muted">
          {!online ? "Off" : failed ? "No signal" : "…"}
        </div>
      )}
    </div>
  );
}
