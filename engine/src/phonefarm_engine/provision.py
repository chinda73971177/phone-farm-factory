from __future__ import annotations

import re
from pathlib import Path

from .adb_ops import AdbClient
from .cuttlefish import CuttlefishBackend
from .images import ensure_qcow2, load_images
from .models import (
    DEFAULT_PROFILES,
    PhoneInstance,
    PhoneSpec,
    PhoneStatus,
    TaskRecord,
    TaskStatus,
    utcnow,
)
from .registry import registry
from .settings import settings
from .util import host_facts

_SAFE_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$")


def _safe_phone_dirname(name: str) -> str:
    safe = name.strip().replace(" ", "-")
    if not _SAFE_NAME_RE.fullmatch(safe):
        raise RuntimeError("Invalid phone name for filesystem path")
    return safe.lower()


def _assert_under(base: Path, target: Path) -> Path:
    base_resolved = base.resolve()
    target_resolved = target.resolve()
    if not target_resolved.is_relative_to(base_resolved):
        raise RuntimeError(f"Refusing path outside {base_resolved}: {target_resolved}")
    return target_resolved


class Provisioner:
    def __init__(self) -> None:
        self.backend = CuttlefishBackend()

    def create_phone(self, spec: PhoneSpec) -> tuple[PhoneInstance, TaskRecord]:
        task = TaskRecord(type="create_phone", status=TaskStatus.running, message="starting")
        registry.upsert_task(task)

        def step(name: str, detail: str = "") -> None:
            task.steps.append({"name": name, "detail": detail, "at": utcnow().isoformat()})
            task.message = name
            task.updated_at = utcnow()
            registry.upsert_task(task)

        try:
            step("validate_resources")
            facts = host_facts()
            if not facts.get("kvm"):
                raise RuntimeError("/dev/kvm missing")
            mem_kb = facts.get("mem_kb") or 0
            profile = next((p for p in DEFAULT_PROFILES if p.id == spec.profile_id), DEFAULT_PROFILES[0])
            cpus = spec.cpus or profile.cpus
            ram_mb = spec.ram_mb or profile.ram_mb
            disk_gb = spec.disk_gb or profile.disk_gb
            if mem_kb and ram_mb * 1024 > mem_kb * 0.7:
                raise RuntimeError(
                    f"Requested RAM {ram_mb} MiB is too large for host MemTotal={mem_kb} KiB"
                )

            step("select_image", spec.image_id)
            images = load_images()
            image = next((i for i in images if i.id == spec.image_id), None)
            if image is None:
                raise RuntimeError(
                    f"Unknown image_id={spec.image_id}. Register an image under {settings.images_dir}"
                )

            safe_name = _safe_phone_dirname(spec.name)
            phone = PhoneInstance(
                name=spec.name.strip(),
                project=spec.project,
                image_id=image.id,
                profile_id=profile.id,
                cpus=cpus,
                ram_mb=ram_mb,
                disk_gb=disk_gb,
                width=spec.width or profile.width,
                height=spec.height or profile.height,
                dpi=spec.dpi or profile.dpi,
                home_dir="",
                status=PhoneStatus.creating,
            )
            home = _assert_under(
                settings.phones_dir,
                settings.phones_dir / f"{safe_name}-{phone.id[:8]}",
            )
            phone.home_dir = str(home)
            task.phone_id = phone.id
            registry.upsert_phone(phone)
            registry.upsert_task(task)

            step("allocate_storage")
            home.mkdir(parents=True, exist_ok=True)
            ensure_qcow2(home / "userdata.qcow2", disk_gb)

            step("prepare_cuttlefish_home")
            self.backend.prepare_home(phone, Path(image.path))

            step("start_instance")
            phone = self.backend.start(phone)
            registry.upsert_phone(phone)

            step("wait_adb_boot")
            if phone.adb_serial:
                adb = AdbClient(phone.adb_serial)
                try:
                    adb.wait_boot_completed(timeout=420)
                    phone.status = PhoneStatus.running
                    phone.metadata["android_version"] = adb.getprop("ro.build.version.release")
                    phone.metadata["device"] = adb.getprop("ro.product.model")
                except Exception as boot_exc:  # noqa: BLE001
                    phone.status = PhoneStatus.booting
                    phone.error = f"started but boot wait failed: {boot_exc}"
            registry.upsert_phone(phone)

            task.status = TaskStatus.succeeded
            task.message = "phone created"
            task.updated_at = utcnow()
            registry.upsert_task(task)
            return phone, task
        except Exception as exc:  # noqa: BLE001
            task.status = TaskStatus.failed
            task.message = str(exc)
            task.updated_at = utcnow()
            registry.upsert_task(task)
            if task.phone_id:
                phone = registry.get_phone(task.phone_id)
                if phone:
                    phone.status = PhoneStatus.error
                    phone.error = str(exc)
                    phone.updated_at = utcnow()
                    registry.upsert_phone(phone)
            raise

    def delete_phone(self, phone_id: str, *, wipe: bool = True) -> None:
        phone = registry.get_phone(phone_id)
        if not phone:
            return
        try:
            self.backend.stop(phone)
        except Exception:  # noqa: BLE001
            pass
        if wipe and phone.home_dir:
            home = _assert_under(settings.phones_dir, Path(phone.home_dir))
            if home.exists():
                for child in sorted(home.rglob("*"), reverse=True):
                    if child.is_file() or child.is_symlink():
                        child.unlink(missing_ok=True)
                    elif child.is_dir():
                        child.rmdir()
                home.rmdir()
        registry.delete_phone(phone_id)
