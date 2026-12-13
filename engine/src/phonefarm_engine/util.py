from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path
from typing import Any


class CommandError(RuntimeError):
    def __init__(self, cmd: list[str], returncode: int, stdout: str, stderr: str) -> None:
        super().__init__(f"command failed ({returncode}): {' '.join(cmd)}\n{stderr or stdout}")
        self.cmd = cmd
        self.returncode = returncode
        self.stdout = stdout
        self.stderr = stderr


def run(
    cmd: list[str],
    *,
    cwd: Path | None = None,
    env: dict[str, str] | None = None,
    timeout: int | None = 120,
    check: bool = True,
) -> subprocess.CompletedProcess[str]:
    proc = subprocess.run(
        cmd,
        cwd=str(cwd) if cwd else None,
        env=env,
        text=True,
        capture_output=True,
        timeout=timeout,
        check=False,
    )
    if check and proc.returncode != 0:
        raise CommandError(cmd, proc.returncode, proc.stdout, proc.stderr)
    return proc


def which(binary: str) -> str | None:
    return shutil.which(binary)


def host_facts() -> dict[str, Any]:
    facts: dict[str, Any] = {
        "kvm": Path("/dev/kvm").exists(),
        "launch_cvd": which("launch_cvd"),
        "cvd": which("cvd"),
        "adb": which("adb"),
        "qemu": which("qemu-system-x86_64"),
        "ovs": which("ovs-vsctl"),
    }
    try:
        mem = Path("/proc/meminfo").read_text(encoding="utf-8")
        for line in mem.splitlines():
            if line.startswith("MemTotal:"):
                facts["mem_kb"] = int(line.split()[1])
                break
    except OSError:
        facts["mem_kb"] = None
    try:
        facts["cpus"] = Path("/proc/cpuinfo").read_text(encoding="utf-8").count("processor\t:")
    except OSError:
        facts["cpus"] = None
    return facts


def dumps(obj: Any) -> str:
    return json.dumps(obj, indent=2, default=str)
