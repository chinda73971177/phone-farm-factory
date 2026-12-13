from __future__ import annotations

import json
import os
import re
import signal
import time
from pathlib import Path

from .models import PhoneInstance, PhoneStatus, utcnow
from .settings import settings
from .util import CommandError, host_facts, run, which


def _ports_from_instance(inst: dict) -> dict:
    out: dict = {}
    if inst.get("adb_port"):
        out["adb_port"] = int(inst["adb_port"])
    if inst.get("adb_serial"):
        out["adb_serial"] = str(inst["adb_serial"])
    if inst.get("webrtc_device_id"):
        out["webrtc_device_id"] = str(inst["webrtc_device_id"])
    return out


def _parse_cvd_instance_ports(text: str, *, group: str, instance: str) -> dict:
    """Extract adb_port / adb_serial from `cvd create` or `cvd fleet` JSON blobs."""
    # Prefer regex extraction — CVD mixes JSON with log lines and pretty-prints.
    adb_ports = [int(x) for x in re.findall(r"\"adb_port\"\s*:\s*(\d+)", text)]
    adb_serials = re.findall(r"\"adb_serial\"\s*:\s*\"([^\"]+)\"", text)
    device_ids = re.findall(r"\"webrtc_device_id\"\s*:\s*\"([^\"]+)\"", text)
    if adb_ports:
        out: dict = {"adb_port": adb_ports[-1]}
        if adb_serials:
            out["adb_serial"] = adb_serials[-1]
        elif out.get("adb_port"):
            out["adb_serial"] = f"127.0.0.1:{out['adb_port']}"
        if device_ids:
            out["webrtc_device_id"] = device_ids[-1]
        return out

    # Structured parse when a clean JSON document is available.
    for raw in (text,):
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            data = None
        if not isinstance(data, dict):
            continue
        groups = data.get("groups")
        if isinstance(groups, list):
            for g in groups:
                if group and g.get("group_name") not in (None, group):
                    continue
                for inst in g.get("instances") or []:
                    if instance and inst.get("instance_name") not in (None, instance):
                        if len(g.get("instances") or []) > 1:
                            continue
                    ports = _ports_from_instance(inst)
                    if ports:
                        return ports
        if data.get("instances"):
            if group and data.get("group_name") not in (None, group):
                pass
            else:
                for inst in data["instances"]:
                    ports = _ports_from_instance(inst)
                    if ports:
                        return ports
    return {}

_GROUP_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,62}$")


def _safe_group_name(phone_id: str) -> str:
    # CVD rejects names like "pf-1712f966" (hyphen). Use alphanumeric only.
    raw = f"pf{phone_id.replace('-', '')[:10]}"
    if not _GROUP_RE.fullmatch(raw):
        raw = "pfphone01"
    return raw


def _safe_instance_name(name: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9_]", "_", name.strip())[:48]
    if not cleaned or not cleaned[0].isalpha():
        cleaned = f"phone_{cleaned}"[:48]
    return cleaned or "phone"


def _looks_like_cf_image(path: Path) -> bool:
    """True when directory has guest images and/or CF host package bits."""
    if not path.is_dir():
        return False
    imgs = list(path.glob("*.img")) + list(path.glob("*.qcow2"))
    has_bin = (path / "bin").is_dir() or (path / "bin" / "launch_cvd").exists()
    has_super = (path / "super.img").exists() or (path / "system.img").exists()
    return bool(imgs or has_bin or has_super)


class CuttlefishBackend:
    """Lifecycle operations against Google Cuttlefish (`cvd`)."""

    def available(self) -> bool:
        facts = host_facts()
        return bool(facts["kvm"] and (facts["launch_cvd"] or facts["cvd"]))

    def prepare_home(self, phone: PhoneInstance, image_path: Path) -> Path:
        home = Path(phone.home_dir)
        home.mkdir(parents=True, exist_ok=True)
        (home / "logs").mkdir(exist_ok=True)
        meta = home / "phone.json"
        meta.write_text(phone.model_dump_json(indent=2), encoding="utf-8")

        link = home / "system_image"
        if link.exists() or link.is_symlink():
            link.unlink()
        link.symlink_to(image_path, target_is_directory=True)

        if not _looks_like_cf_image(image_path):
            raise RuntimeError(
                f"Image at {image_path} is not a bootable Cuttlefish Android tree "
                "(expected *.img / host package). Fetch a real build with: "
                "cvd fetch --default_build=aosp-android-latest-release/"
                "aosp_cf_x86_64_only_phone-userdebug "
                "--target_directory=/opt/phonefarm/images/aosp_cf"
            )

        group_name = _safe_group_name(phone.id)
        instance_name = _safe_instance_name(phone.name)
        # Keep a sidecar config for debugging; create uses host/product paths.
        spec = {
            "instances": [
                {
                    "name": instance_name,
                    "disk": {"default_build": str(image_path.resolve())},
                    "vm": {"cpus": phone.cpus, "memory_mb": phone.ram_mb},
                }
            ]
        }
        (home / "cvd_config.json").write_text(json.dumps(spec, indent=2), encoding="utf-8")
        phone.metadata = {
            **(phone.metadata or {}),
            "cvd_group": group_name,
            "cvd_instance": instance_name,
            "image_path": str(image_path.resolve()),
        }
        return home

    def start(self, phone: PhoneInstance) -> PhoneInstance:
        if not Path("/dev/kvm").exists():
            raise RuntimeError("/dev/kvm is missing; enable nested virtualization first")
        home = Path(phone.home_dir)
        image = home / "system_image"
        if not image.exists():
            raise FileNotFoundError(f"missing system image link at {image}")
        image = image.resolve()

        log_file = home / "logs" / "launch_cvd.log"
        env = os.environ.copy()
        # CVD stores per-user state under HOME; keep it on the phone home.
        env["HOME"] = str(home)
        env["ANDROID_HOST_OUT"] = str(image)
        env["ANDROID_PRODUCT_OUT"] = str(image)

        launch = which(settings.launch_cvd_bin) or which("launch_cvd")
        cvd = which(settings.cvd_bin) or which("cvd")
        group = (phone.metadata or {}).get("cvd_group") or _safe_group_name(phone.id)
        instance = (phone.metadata or {}).get("cvd_instance") or _safe_instance_name(phone.name)

        phone.status = PhoneStatus.starting
        phone.updated_at = utcnow()
        create_out = ""

        try:
            if cvd:
                # Flag-based mode: real host+guest artifacts in the same fetched dir.
                create_cmd = [
                    cvd,
                    "create",
                    f"--host_path={image}",
                    f"--product_path={image}",
                    f"--group_name={group}",
                    f"--instance_name={instance}",
                    "--start",
                    f"--cpus={phone.cpus}",
                    f"--memory_mb={phone.ram_mb}",
                    f"--x_res={phone.width}",
                    f"--y_res={phone.height}",
                    f"--dpi={phone.dpi}",
                    # Lower FPS cuts SwiftShader + WebRTC encode cost on nested Hyper-V.
                    "--refresh_rate_hz=30",
                    "--report_anonymous_usage_stats=n",
                    "--start_webrtc=true",
                    # Nested Hyper-V / Ubuntu 24.04 AppArmor blocks crosvm minijail
                    # (unshare CLONE_NEWNS / CAP_SYS_ADMIN under unprivileged_userns).
                    # Nested Hyper-V: sandbox + OpenWrt WiFi AP VM are unstable;
                    # eth NAT still gives the guest internet without --enable_wifi.
                    "--enable_sandbox=false",
                    "--gpu_mode=guest_swiftshader",
                    "--enable_wifi=false",
                    "--enable_audio=false",
                ]
                # Always clear a prior group first. Stuck "Starting" leftovers from API
                # timeouts make `cvd start` hang and `cvd create` fail with already-exists.
                def _clear_group() -> None:
                    run([cvd, "stop", f"--group_name={group}"], cwd=home, env=env, timeout=120, check=False)
                    run([cvd, "remove", f"--group_name={group}"], cwd=home, env=env, timeout=120, check=False)
                    time.sleep(2)

                _clear_group()
                try:
                    create_out = self._run_logged(create_cmd, cwd=home, env=env, log_file=log_file)
                except CommandError as create_exc:
                    msg = str(create_exc).lower()
                    retryable = any(
                        token in msg
                        for token in (
                            "already exists",
                            "group not found",
                            "virtual_device_boot_failed",
                            "already started",
                        )
                    )
                    if not retryable:
                        raise
                    _clear_group()
                    create_out = self._run_logged(create_cmd, cwd=home, env=env, log_file=log_file)
            elif launch:
                cmd = [
                    launch,
                    "-daemon",
                    f"--cpus={phone.cpus}",
                    f"--memory_mb={phone.ram_mb}",
                    f"--x_res={phone.width}",
                    f"--y_res={phone.height}",
                    f"--dpi={phone.dpi}",
                    "--report_anonymous_usage_stats=n",
                    "--start_webrtc=true",
                    "--enable_sandbox=false",
                    "--gpu_mode=guest_swiftshader",
                    "--enable_wifi=false",
                ]
                create_out = self._run_logged(cmd, cwd=image, env=env, log_file=log_file)
            else:
                raise RuntimeError(
                    "Neither `cvd` nor `launch_cvd` found. Install android-cuttlefish packages first."
                )
        except CommandError as exc:
            phone.status = PhoneStatus.error
            phone.error = str(exc)
            phone.updated_at = utcnow()
            raise

        phone.status = PhoneStatus.booting
        phone.error = None
        phone.updated_at = utcnow()

        ports = _parse_cvd_instance_ports(create_out, group=group, instance=instance)
        if not ports.get("adb_port") and cvd:
            # Fleet is authoritative when create logs omit JSON.
            fleet = run(
                [cvd, "fleet"],
                cwd=home,
                env=env,
                timeout=60,
                check=False,
            )
            ports = {
                **ports,
                **_parse_cvd_instance_ports(
                    (fleet.stdout or "") + (fleet.stderr or ""),
                    group=group,
                    instance=instance,
                ),
            }

        # Operator HTTPS :1443 is self-signed (browser warnings). Prefer HTTP :1080 /
        # same-origin /devices/{id}/files/client.html (NOT /android/ — that breaks
        # client.html WebSocket paths which are rooted at /devices/...).
        phone.adb_port = int(ports.get("adb_port") or phone.adb_port or 6520)
        phone.webrtc_port = phone.webrtc_port or 1080
        phone.adb_serial = str(
            ports.get("adb_serial") or phone.adb_serial or f"127.0.0.1:{phone.adb_port}"
        )
        device_id = ports.get("webrtc_device_id") or (phone.metadata or {}).get("webrtc_device_id")
        phone.metadata = {
            **(phone.metadata or {}),
            "display": "cuttlefish-webrtc",
            "operator_http_port": 1080,
            "operator_https_port": 1443,
            "cvd_group": group,
            "cvd_instance": instance,
            **({"webrtc_device_id": device_id} if device_id else {}),
            **(
                {"webrtc_url": f"/devices/{device_id}/files/client.html"}
                if device_id
                else {"webrtc_url": "/devices/"}
            ),
        }

        # Match create-phone: wait for boot so API status becomes "running".
        if phone.adb_serial:
            try:
                from .adb_ops import AdbClient

                adb = AdbClient(phone.adb_serial)
                adb.wait_boot_completed(timeout=420)
                phone.status = PhoneStatus.running
                phone.error = None
                phone.metadata = {
                    **(phone.metadata or {}),
                    "android_version": adb.getprop("ro.build.version.release"),
                    "device": adb.getprop("ro.product.model"),
                }
            except Exception as boot_exc:  # noqa: BLE001
                # Device may still come up; keep booting rather than erroring hard.
                phone.status = PhoneStatus.booting
                phone.error = f"started but boot wait failed: {boot_exc}"
        else:
            phone.status = PhoneStatus.booting
        phone.updated_at = utcnow()
        return phone

    def stop(self, phone: PhoneInstance) -> PhoneInstance:
        home = Path(phone.home_dir)
        cvd = which(settings.cvd_bin) or which("cvd")
        stop_cvd = which("stop_cvd")
        group = (phone.metadata or {}).get("cvd_group") or _safe_group_name(phone.id)
        try:
            if cvd:
                run([cvd, "stop", f"--group_name={group}"], cwd=home, timeout=120, check=False)
                run([cvd, "remove", f"--group_name={group}"], cwd=home, timeout=120, check=False)
            elif stop_cvd:
                run([stop_cvd], cwd=home, timeout=120, check=False)
            else:
                self._kill_by_pidfile(home)
        finally:
            phone.status = PhoneStatus.stopped
            phone.updated_at = utcnow()
        return phone

    def reboot(self, phone: PhoneInstance) -> PhoneInstance:
        self.stop(phone)
        time.sleep(2)
        return self.start(phone)

    def _run_logged(self, cmd: list[str], *, cwd: Path, env: dict, log_file: Path) -> str:
        with log_file.open("a", encoding="utf-8") as fh:
            fh.write(f"\n=== start {utcnow().isoformat()} ===\n")
            fh.write(" ".join(cmd) + "\n")
        try:
            proc = run(cmd, cwd=cwd, env=env, timeout=600)
            with log_file.open("a", encoding="utf-8") as fh:
                fh.write(proc.stdout)
                fh.write(proc.stderr)
            return (proc.stdout or "") + (proc.stderr or "")
        except CommandError as exc:
            with log_file.open("a", encoding="utf-8") as fh:
                fh.write(exc.stdout)
                fh.write(exc.stderr)
            raise

    def _kill_by_pidfile(self, home: Path) -> None:
        for name in ("cuttlefish_runtime/launcher.pid", "launcher.pid"):
            pid_file = home / name
            if pid_file.exists():
                try:
                    pid = int(pid_file.read_text(encoding="utf-8").strip())
                    os.kill(pid, signal.SIGTERM)
                except (ValueError, ProcessLookupError, PermissionError, OSError):
                    pass
