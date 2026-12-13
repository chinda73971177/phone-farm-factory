from __future__ import annotations

import shutil
import subprocess
from typing import Any


class AdbInputError(RuntimeError):
    pass


def _adb_bin() -> str:
    path = shutil.which("adb")
    if not path:
        raise AdbInputError("adb not found on PATH")
    return path


def _run(serial: str, args: list[str], timeout: int = 20) -> str:
    cmd = [_adb_bin(), "-s", serial, *args]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, check=False)
    if proc.returncode != 0:
        raise AdbInputError((proc.stderr or proc.stdout or f"adb failed: {cmd}").strip())
    return (proc.stdout or "").strip()


def capture_screenshot(serial: str, timeout: int = 25) -> bytes:
    """Return PNG bytes from `adb exec-out screencap -p`."""
    ensure_online(serial)
    cmd = [_adb_bin(), "-s", serial, "exec-out", "screencap", "-p"]
    proc = subprocess.run(cmd, capture_output=True, timeout=timeout, check=False)
    if proc.returncode != 0:
        err = (proc.stderr or b"").decode("utf-8", "replace").strip()
        raise AdbInputError(err or f"screencap failed for {serial}")
    data = proc.stdout or b""
    # Windows adb can corrupt PNG CRLF; Linux host keeps a valid signature.
    if data.startswith(b"\x89PNG\r\r\n"):
        data = data.replace(b"\r\n", b"\n")
    if not data.startswith(b"\x89PNG\r\n\x1a\n") and not data.startswith(b"\x89PNG\n\x1a\n"):
        if not data.startswith(b"\x89PNG"):
            raise AdbInputError("screencap did not return a PNG")
    return data


def install_apk(serial: str, apk_path: str, timeout: int = 180) -> str:
    """Install (replace) an APK on the device via adb."""
    ensure_online(serial)
    return _run(serial, ["install", "-r", apk_path], timeout=timeout)


def ensure_online(serial: str) -> None:
    # Best-effort reconnect for tcp serials like 127.0.0.1:6523
    def _state() -> str:
        state = subprocess.run(
            [_adb_bin(), "-s", serial, "get-state"],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
        return (state.stdout or state.stderr or "").strip()

    if ":" in serial:
        subprocess.run([_adb_bin(), "connect", serial], capture_output=True, text=True, timeout=10, check=False)
    current = _state()
    if current != "device" and ":" in serial:
        subprocess.run([_adb_bin(), "disconnect", serial], capture_output=True, text=True, timeout=10, check=False)
        subprocess.run([_adb_bin(), "connect", serial], capture_output=True, text=True, timeout=10, check=False)
        current = _state()
    if current != "device":
        raise AdbInputError(f"adb device not ready: {serial} state={current}")


def getprop(serial: str, key: str, timeout: int = 15) -> str:
    ensure_online(serial)
    return _run(serial, ["shell", "getprop", key], timeout=timeout)


def run_action(serial: str, action: dict[str, Any]) -> dict[str, Any]:
    ensure_online(serial)
    kind = str(action.get("type") or action.get("action") or "").lower()
    if kind == "tap":
        x, y = int(action["x"]), int(action["y"])
        _run(serial, ["shell", "input", "tap", str(x), str(y)])
        return {"ok": True, "type": "tap", "x": x, "y": y}
    if kind == "swipe":
        x1, y1 = int(action["x1"]), int(action["y1"])
        x2, y2 = int(action["x2"]), int(action["y2"])
        dur = int(action.get("duration_ms") or 200)
        _run(serial, ["shell", "input", "swipe", str(x1), str(y1), str(x2), str(y2), str(dur)])
        return {"ok": True, "type": "swipe", "x1": x1, "y1": y1, "x2": x2, "y2": y2, "duration_ms": dur}
    if kind in {"key", "keyevent"}:
        code = str(action.get("keycode") or action.get("key") or "")
        if not code:
            raise AdbInputError("keycode required")
        _run(serial, ["shell", "input", "keyevent", code])
        return {"ok": True, "type": "key", "keycode": code}
    if kind == "text":
        text = str(action.get("text") or "")
        _run(serial, ["shell", "input", "text", text.replace(" ", "%s")])
        return {"ok": True, "type": "text", "len": len(text)}
    if kind == "home":
        _run(serial, ["shell", "input", "keyevent", "3"])
        return {"ok": True, "type": "home"}
    if kind == "back":
        _run(serial, ["shell", "input", "keyevent", "4"])
        return {"ok": True, "type": "back"}
    if kind == "unlock":
        _run(serial, ["shell", "locksettings", "set-disabled", "true"], timeout=15)
        _run(serial, ["shell", "wm", "dismiss-keyguard"], timeout=15)
        _run(serial, ["shell", "input", "keyevent", "82"], timeout=15)
        _run(serial, ["shell", "input", "keyevent", "3"], timeout=15)
        _run(serial, ["shell", "input", "swipe", "540", "1700", "540", "300", "150"], timeout=15)
        return {"ok": True, "type": "unlock"}
    raise AdbInputError(f"unknown input type: {kind}")
