from __future__ import annotations

import hashlib
import json
from pathlib import Path

from .models import AndroidImage, utcnow
from .settings import settings
from .util import run


MANIFEST_NAME = "images.json"


def _manifest_path() -> Path:
    settings.images_dir.mkdir(parents=True, exist_ok=True)
    return settings.images_dir / MANIFEST_NAME


def load_images() -> list[AndroidImage]:
    path = _manifest_path()
    if not path.exists():
        return []
    data = json.loads(path.read_text(encoding="utf-8"))
    return [AndroidImage.model_validate(item) for item in data]


def save_images(images: list[AndroidImage]) -> None:
    path = _manifest_path()
    path.write_text(
        json.dumps([i.model_dump(mode="json") for i in images], indent=2, default=str),
        encoding="utf-8",
    )


def register_local_image(
    *,
    name: str,
    version: str,
    path: Path,
    arch: str = "x86_64",
    image_id: str | None = None,
) -> AndroidImage:
    path = path.resolve()
    if not path.exists():
        raise FileNotFoundError(path)
    digest = hashlib.sha256(str(path).encode()).hexdigest()[:12]
    image = AndroidImage(
        id=image_id or f"{name}-{version}-{digest}",
        name=name,
        version=version,
        arch=arch,
        path=str(path),
        size_bytes=_dir_size(path) if path.is_dir() else path.stat().st_size,
        created_at=utcnow(),
    )
    images = [i for i in load_images() if i.id != image.id]
    images.append(image)
    save_images(images)
    return image


def _dir_size(path: Path) -> int:
    total = 0
    for p in path.rglob("*"):
        if p.is_file():
            total += p.stat().st_size
    return total


def fetch_aosp_cf_image(
    *,
    build_id: str = "aosp_cf_x86_64_phone-userdebug",
    dest_name: str | None = None,
) -> AndroidImage:
    """
    Download helper placeholder.

    Official Cuttlefish images are large and versioned. Operators should place
    unpacked image directories under /opt/phonefarm/images and register them.
    This function documents the expected layout and validates an existing tree.
    """
    dest = settings.images_dir / (dest_name or build_id)
    if not dest.exists():
        raise FileNotFoundError(
            f"Image directory not found: {dest}. "
            "Download an official Cuttlefish x86_64 image pack, unpack it here, "
            "then re-run image register."
        )
    required = ["android-info.txt"]
    missing = [name for name in required if not (dest / name).exists() and not any(dest.glob("*.img"))]
    if missing and not any(dest.glob("*")):
        raise FileNotFoundError(f"Image directory {dest} looks empty")
    return register_local_image(name=build_id, version="local", path=dest)


def ensure_qcow2(path: Path, size_gb: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        return
    run(["qemu-img", "create", "-f", "qcow2", str(path), f"{size_gb}G"])
