from __future__ import annotations

import os
import signal
import time
from pathlib import Path

from .models import PhoneInstance, PhoneStatus, utcnow
from .settings import settings
from .util import CommandError, host_facts, run, which


class CuttlefishBackend:
    """Lifecycle operations against Google Cuttlefish (launch_cvd / cvd)."""

    def available(self) -> bool:
        facts = host_facts()
        return bool(facts["kvm"] and (facts["launch_cvd"] or facts["cvd"]))

    def prepare_home(self, phone: PhoneInstance, image_path: Path) -> Path:
        home = Path(phone.home_dir)
        home.mkdir(parents=True, exist_ok=True)
        (home / "logs").mkdir(exist_ok=True)
        meta = home / "phone.json"
        meta.write_text(phone.model_dump_json(indent=2), encoding="utf-8")
        # Keep a symlink to the immutable system image tree.
        link = home / "system_image"
        if link.exists() or link.is_symlink():
            link.unlink()
        link.symlink_to(image_path, target_is_directory=True)
        return home

    def start(self, phone: PhoneInstance) -> PhoneInstance:
        if not Path("/dev/kvm").exists():
            raise RuntimeError("/dev/kvm is missing; enable nested virtualization first")
        home = Path(phone.home_dir)
        image = home / "system_image"
        if not image.exists():
            raise FileNotFoundError(f"missing system image link at {image}")

        log_file = home / "logs" / "launch_cvd.log"
        env = os.environ.copy()
        env["HOME"] = str(home)
        env["ANDROID_HOST_OUT"] = str(image)

        launch = which(settings.launch_cvd_bin) or which("launch_cvd")
        cvd = which(settings.cvd_bin) or which("cvd")

        # Prefer modern `cvd start` when available; fall back to launch_cvd.
        if cvd:
            cmd = [
                cvd,
                "start",
                f"--instance_dir={home}",
                f"--cpus={phone.cpus}",
                f"--memory_mb={phone.ram_mb}",
                f"--x_res={phone.width}",
                f"--y_res={phone.height}",
                f"--dpi={phone.dpi}",
                "--report_anonymous_usage_stats=n",
            ]
            cwd = home
        elif launch:
            cmd = [
                launch,
                f"-daemon",
                f"--cpus={phone.cpus}",
                f"--memory_mb={phone.ram_mb}",
                f"--x_res={phone.width}",
                f"--y_res={phone.height}",
                f"--dpi={phone.dpi}",
                "--report_anonymous_usage_stats=n",
            ]
            cwd = image if image.is_dir() else home
        else:
            raise RuntimeError(
                "Neither `cvd` nor `launch_cvd` found. Install android-cuttlefish packages first."
            )

        phone.status = PhoneStatus.starting
        phone.updated_at = utcnow()
        with log_file.open("a", encoding="utf-8") as fh:
            fh.write(f"\n=== start {utcnow().isoformat()} ===\n")
            fh.write(" ".join(cmd) + "\n")
        try:
            proc = run(cmd, cwd=cwd, env=env, timeout=180)
            with log_file.open("a", encoding="utf-8") as fh:
                fh.write(proc.stdout)
                fh.write(proc.stderr)
        except CommandError as exc:
            phone.status = PhoneStatus.error
            phone.error = str(exc)
            phone.updated_at = utcnow()
            with log_file.open("a", encoding="utf-8") as fh:
                fh.write(exc.stdout)
                fh.write(exc.stderr)
            raise

        phone.status = PhoneStatus.booting
        phone.error = None
        phone.updated_at = utcnow()
        phone.adb_serial = phone.adb_serial or self._guess_adb_serial(phone)
        return phone

    def stop(self, phone: PhoneInstance) -> PhoneInstance:
        home = Path(phone.home_dir)
        cvd = which(settings.cvd_bin) or which("cvd")
        stop_cvd = which("stop_cvd")
        try:
            if cvd:
                run([cvd, "stop", f"--instance_dir={home}"], timeout=120, check=False)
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

    def _guess_adb_serial(self, phone: PhoneInstance) -> str:
        # Default Cuttlefish ADB port base is 6520 for instance 1.
        port = phone.adb_port or 6520
        return f"0.0.0.0:{port}"

    def _kill_by_pidfile(self, home: Path) -> None:
        for name in ("cuttlefish_runtime/launcher.pid", "launcher.pid"):
            pid_file = home / name
            if pid_file.exists():
                try:
                    pid = int(pid_file.read_text(encoding="utf-8").strip())
                    os.kill(pid, signal.SIGTERM)
                except (ValueError, ProcessLookupError, PermissionError, OSError):
                    pass
