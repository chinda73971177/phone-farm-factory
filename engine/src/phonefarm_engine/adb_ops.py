from __future__ import annotations

from .settings import settings
from .util import run


class AdbClient:
    def __init__(self, serial: str | None = None) -> None:
        self.serial = serial
        self.adb = settings.adb_bin

    def _base(self) -> list[str]:
        cmd = [self.adb]
        if self.serial:
            cmd += ["-s", self.serial]
        return cmd

    def devices(self) -> str:
        return run([self.adb, "devices", "-l"], timeout=30).stdout

    def wait_for_device(self, timeout: int = 180) -> None:
        run(self._base() + ["wait-for-device"], timeout=timeout)

    def wait_boot_completed(self, timeout: int = 420) -> None:
        # Nested boots can exceed 3 minutes before adbd is reachable.
        self.wait_for_device(timeout=timeout)
        deadline_cmd = self._base() + [
            "shell",
            "while [[ -z $(getprop sys.boot_completed) ]]; do sleep 1; done",
        ]
        run(deadline_cmd, timeout=timeout)

    def getprop(self, key: str) -> str:
        return run(self._base() + ["shell", "getprop", key], timeout=30).stdout.strip()

    def shell(self, *args: str, timeout: int = 60) -> str:
        return run(self._base() + ["shell", *args], timeout=timeout).stdout

    def install(self, apk_path: str) -> str:
        return run(self._base() + ["install", "-r", apk_path], timeout=180).stdout

    def uninstall(self, package: str) -> str:
        return run(self._base() + ["uninstall", package], timeout=60).stdout

    def screenshot(self, dest: str) -> str:
        remote = "/sdcard/phonefarm-screen.png"
        self.shell("screencap", "-p", remote)
        run(self._base() + ["pull", remote, dest], timeout=60)
        return dest

    def input_tap(self, x: int, y: int) -> None:
        self.shell("input", "tap", str(x), str(y))

    def input_text(self, text: str) -> None:
        self.shell("input", "text", text.replace(" ", "%s"))

    def reboot(self) -> None:
        run(self._base() + ["reboot"], timeout=60, check=False)

    def logcat_tail(self, lines: int = 200) -> str:
        return run(self._base() + ["logcat", "-d", "-t", str(lines)], timeout=60).stdout
