from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path
from typing import Any


class EngineBridge:
    """Call the host-side phonefarm-engine CLI. Never executes raw user shell."""

    def __init__(self) -> None:
        self.binary = shutil.which("phonefarm-engine") or "phonefarm-engine"

    def available(self) -> bool:
        return shutil.which(self.binary.split()[0] if " " not in self.binary else self.binary) is not None

    def _run(self, args: list[str], timeout: int = 300) -> dict[str, Any] | str:
        cmd = [self.binary, *args]
        env = os.environ.copy()
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, env=env, check=False)
        if proc.returncode != 0:
            raise RuntimeError(proc.stderr.strip() or proc.stdout.strip() or f"engine failed: {cmd}")
        text = proc.stdout.strip()
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            return text

    def host_facts(self) -> dict[str, Any]:
        try:
            result = self._run(["host-facts"], timeout=30)
            return result if isinstance(result, dict) else {"raw": result}
        except Exception as exc:  # noqa: BLE001
            return {"error": str(exc), "kvm": Path("/dev/kvm").exists()}

    def create_phone(self, *, name: str, image_id: str, profile_id: str, **kwargs: Any) -> dict[str, Any]:
        args = ["create-phone", "--name", name, "--image-id", image_id, "--profile-id", profile_id]
        for key in ("project", "cpus", "ram_mb", "disk_gb", "width", "height", "dpi"):
            val = kwargs.get(key)
            if val is not None:
                args += [f"--{key.replace('_', '-')}", str(val)]
        result = self._run(args, timeout=900)
        if not isinstance(result, dict):
            raise RuntimeError(f"unexpected engine output: {result}")
        return result

    def stop_phone(self, phone_id: str) -> dict[str, Any]:
        result = self._run(["stop-phone", phone_id], timeout=180)
        return result if isinstance(result, dict) else {"raw": result}

    def start_phone(self, phone_id: str) -> dict[str, Any]:
        # Nested Hyper-V CVD boots often need 5–10+ minutes; keep below create timeout.
        result = self._run(["start-phone", phone_id], timeout=900)
        return result if isinstance(result, dict) else {"raw": result}

    def reboot_phone(self, phone_id: str) -> dict[str, Any]:
        result = self._run(["reboot-phone", phone_id], timeout=900)
        return result if isinstance(result, dict) else {"raw": result}

    def phone_status(self, phone_id: str) -> dict[str, Any]:
        result = self._run(["phone-status", phone_id], timeout=60)
        return result if isinstance(result, dict) else {"raw": result}

    def phone_logs(self, phone_id: str, lines: int = 120) -> dict[str, Any]:
        result = self._run(["phone-logs", phone_id, "--lines", str(lines)], timeout=30)
        return result if isinstance(result, dict) else {"raw": result}

    def delete_phone(self, phone_id: str) -> None:
        self._run(["delete-phone", phone_id], timeout=180)


engine_bridge = EngineBridge()
