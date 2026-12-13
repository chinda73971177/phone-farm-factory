from __future__ import annotations

from pathlib import Path
from typing import Optional

import typer
from rich import print as rprint

from . import __version__
from .adb_ops import AdbClient
from .cuttlefish import CuttlefishBackend
from .images import fetch_aosp_cf_image, load_images, register_local_image
from .models import DEFAULT_PROFILES, PhoneSpec, PhoneStatus
from .provision import Provisioner
from .registry import registry
from .util import dumps, host_facts

app = typer.Typer(add_completion=False, no_args_is_help=True, help="Phone Farm Factory host engine")


@app.command()
def version() -> None:
    """Print engine version."""
    rprint({"version": __version__, "facts": host_facts()})


@app.command("host-facts")
def host_facts_cmd() -> None:
    """Inspect KVM / Cuttlefish / ADB availability."""
    print(dumps(host_facts()))


@app.command("list-profiles")
def list_profiles() -> None:
    print(dumps([p.model_dump() for p in DEFAULT_PROFILES]))


@app.command("list-images")
def list_images_cmd() -> None:
    print(dumps([i.model_dump(mode="json") for i in load_images()]))


@app.command("register-image")
def register_image_cmd(
    path: Path = typer.Argument(..., exists=True, file_okay=False, dir_okay=True),
    name: str = typer.Option(...),
    version: str = typer.Option("local"),
    arch: str = typer.Option("x86_64"),
) -> None:
    image = register_local_image(name=name, version=version, path=path, arch=arch)
    print(dumps(image.model_dump(mode="json")))


@app.command("import-image-dir")
def import_image_dir(path: Path = typer.Argument(..., exists=True)) -> None:
    """Register an existing unpacked Cuttlefish image directory."""
    image = fetch_aosp_cf_image(build_id=path.name, dest_name=path.name)
    # If path is outside images dir, register absolute path.
    if path.resolve() != Path(image.path).resolve():
        image = register_local_image(name=path.name, version="local", path=path)
    print(dumps(image.model_dump(mode="json")))


@app.command("list-phones")
def list_phones() -> None:
    print(dumps([p.model_dump(mode="json") for p in registry.list_phones()]))


@app.command("create-phone")
def create_phone(
    name: str = typer.Option(...),
    image_id: str = typer.Option(...),
    profile_id: str = typer.Option("fast"),
    project: str = typer.Option("default"),
    cpus: Optional[int] = typer.Option(None),
    ram_mb: Optional[int] = typer.Option(None),
    disk_gb: Optional[int] = typer.Option(None),
    width: Optional[int] = typer.Option(None),
    height: Optional[int] = typer.Option(None),
    dpi: Optional[int] = typer.Option(None),
) -> None:
    """Provision a virtual Android phone (requires registered image + cuttlefish)."""
    spec = PhoneSpec(
        name=name,
        image_id=image_id,
        profile_id=profile_id,
        project=project,
        cpus=cpus,
        ram_mb=ram_mb,
        disk_gb=disk_gb,
        width=width,
        height=height,
        dpi=dpi,
    )
    phone, task = Provisioner().create_phone(spec)
    print(dumps({"phone": phone.model_dump(mode="json"), "task": task.model_dump(mode="json")}))


@app.command("start-phone")
def start_phone(phone_id: str) -> None:
    phone = registry.get_phone(phone_id)
    if not phone:
        raise typer.Exit(code=1)
    phone = CuttlefishBackend().start(phone)
    registry.upsert_phone(phone)
    print(dumps(phone.model_dump(mode="json")))


@app.command("stop-phone")
def stop_phone(phone_id: str) -> None:
    phone = registry.get_phone(phone_id)
    if not phone:
        raise typer.Exit(code=1)
    phone = CuttlefishBackend().stop(phone)
    registry.upsert_phone(phone)
    print(dumps(phone.model_dump(mode="json")))


@app.command("reboot-phone")
def reboot_phone(phone_id: str) -> None:
    phone = registry.get_phone(phone_id)
    if not phone:
        raise typer.Exit(code=1)
    phone = CuttlefishBackend().reboot(phone)
    registry.upsert_phone(phone)
    print(dumps(phone.model_dump(mode="json")))


@app.command("phone-status")
def phone_status(phone_id: str) -> None:
    """Return registry phone + live ADB readiness if possible."""
    phone = registry.get_phone(phone_id)
    if not phone:
        raise typer.Exit(code=1)
    live: dict = {"adb_online": False, "boot_completed": None, "android_version": None}
    if phone.adb_serial:
        try:
            adb = AdbClient(phone.adb_serial)
            adb.wait_for_device(timeout=8)
            live["adb_online"] = True
            boot = adb.getprop("sys.boot_completed")
            live["boot_completed"] = boot
            live["android_version"] = adb.getprop("ro.build.version.release")
            if boot == "1" and phone.status in {PhoneStatus.booting, PhoneStatus.starting}:
                phone.status = PhoneStatus.running
                phone.error = None
                registry.upsert_phone(phone)
        except Exception as exc:  # noqa: BLE001
            live["error"] = str(exc)
    print(dumps({"phone": phone.model_dump(mode="json"), "live": live}))


@app.command("phone-logs")
def phone_logs(phone_id: str, lines: int = typer.Option(120, min=20, max=500)) -> None:
    phone = registry.get_phone(phone_id)
    if not phone:
        raise typer.Exit(code=1)
    log_path = Path(phone.home_dir) / "logs" / "launch_cvd.log"
    text = ""
    if log_path.exists():
        raw = log_path.read_text(encoding="utf-8", errors="replace").splitlines()
        text = "\n".join(raw[-lines:])
    print(dumps({"phone_id": phone_id, "path": str(log_path), "lines": text}))


@app.command("delete-phone")
def delete_phone(phone_id: str, wipe: bool = typer.Option(True)) -> None:
    Provisioner().delete_phone(phone_id, wipe=wipe)
    rprint({"deleted": phone_id})


@app.command("adb-devices")
def adb_devices() -> None:
    print(AdbClient().devices())


@app.command("task")
def task_cmd(task_id: str) -> None:
    task = registry.get_task(task_id)
    if not task:
        raise typer.Exit(code=1)
    print(dumps(task.model_dump(mode="json")))


if __name__ == "__main__":
    app()
