from __future__ import annotations

import json
from pathlib import Path

from sqlalchemy.orm import Session

from ..config import settings
from ..models import Agent, AndroidImage, DeviceProfile, Network, Project, RoleName, User
from ..security import hash_password

AGENTS_SEED_PATH = Path(__file__).resolve().parent.parent / "data" / "agents.json"

# Fast is first / create-wizard default: small display = much snappier SwiftShader on nested HV.
DEFAULT_PROFILES = [
    {
        "id": "fast",
        "name": "Fast",
        "cpus": 2,
        "ram_mb": 2048,
        "disk_gb": 8,
        "width": 480,
        "height": 854,
        "dpi": 160,
        "description": "Snappy default (480p, 2 GiB) — best responsiveness on nested Hyper-V",
    },
    {
        "id": "compact",
        "name": "Compact",
        "cpus": 2,
        "ram_mb": 1536,
        "disk_gb": 8,
        "width": 720,
        "height": 1280,
        "dpi": 320,
        "description": "Balanced 720p phone (≈1.5 GiB)",
    },
    {
        "id": "pixel-like",
        "name": "Pixel-like",
        "cpus": 2,
        "ram_mb": 2048,
        "disk_gb": 8,
        "width": 1080,
        "height": 1920,
        "dpi": 420,
        "description": "Standard phone profile (1080p, 2 GiB)",
    },
    {
        "id": "high-dpi",
        "name": "High-DPI",
        "cpus": 2,
        "ram_mb": 2048,
        "disk_gb": 10,
        "width": 1440,
        "height": 3120,
        "dpi": 560,
        "description": "Tall high-density phone display for UI/layout testing",
    },
    {
        "id": "tablet-like",
        "name": "Tablet-like",
        "cpus": 3,
        "ram_mb": 3072,
        "disk_gb": 16,
        "width": 1200,
        "height": 1920,
        "dpi": 280,
        "description": "Tablet form factor; needs more host RAM than compact",
    },
]

LAB_STUB_IMAGE_ID = "lab-stub"
LAB_STUB_DIRNAME = "lab-stub"
LAB_STUB_README = """# Lab stub Android image

This directory is a **placeholder** so the Create Phone wizard and API can
select an image during local / lab UI development.

It is **not** a bootable Cuttlefish image. Launching a phone that uses this
stub will fail until you register a real unpacked AOSP Cuttlefish image under
the same images root (default `/opt/phonefarm/images`).

Example real registration:

```bash
phonefarm-engine register-image /opt/phonefarm/images/aosp_cf_x86_64_phone \\
  --name aosp_cf --version local
```

Or via API `POST /api/images` with a path under the configured images root.
"""


def _load_agent_seeds() -> list[dict]:
    with AGENTS_SEED_PATH.open(encoding="utf-8") as fh:
        data = json.load(fh)
    if not isinstance(data, list) or len(data) != 5:
        raise RuntimeError(f"Expected exactly 5 agent seeds in {AGENTS_SEED_PATH}")
    return data


def seed_agents(db: Session) -> None:
    for row in _load_agent_seeds():
        if db.get(Agent, row["id"]):
            continue
        db.add(
            Agent(
                id=row["id"],
                name=row["name"],
                role=row["role"],
                purpose=row.get("purpose", ""),
                enabled=bool(row.get("enabled", True)),
                model_hint=row.get("model_hint", ""),
                system_prompt=row.get("system_prompt", ""),
                tools=list(row.get("tools") or []),
                phone_create_steps=list(row.get("phone_create_steps") or []),
            )
        )


def _ensure_lab_stub_image(db: Session) -> None:
    """Seed a selectable lab stub image row, fail-closed if path cannot be created."""
    if db.get(AndroidImage, LAB_STUB_IMAGE_ID):
        return

    root = Path(settings.phonefarm_images_root)
    stub_dir = root / LAB_STUB_DIRNAME
    try:
        root_resolved = root.expanduser().resolve()
        stub_dir.mkdir(parents=True, exist_ok=True)
        stub_resolved = stub_dir.resolve()
        if not stub_resolved.is_relative_to(root_resolved):
            return
        readme = stub_resolved / "README.md"
        if not readme.exists():
            readme.write_text(LAB_STUB_README, encoding="utf-8")
        if not stub_resolved.exists():
            return
    except OSError:
        # Fail closed: do not insert a DB row for a missing/unwritable path.
        return

    db.add(
        AndroidImage(
            id=LAB_STUB_IMAGE_ID,
            name="Lab stub (not bootable)",
            version="stub",
            arch="x86_64",
            path=str(stub_resolved),
            size_bytes=0,
        )
    )


def _ensure_operator(db: Session) -> None:
    """Create/update the lab operator when PHONEFARM_OPERATOR_PASSWORD is set."""
    username = (settings.phonefarm_operator_username or "").strip().lower()
    email = (settings.phonefarm_operator_email or "").strip().lower()
    password = settings.phonefarm_operator_password or ""
    if not username or not email or not password:
        return

    user = (
        db.query(User)
        .filter((User.username == username) | (User.email == email))
        .first()
    )
    if user:
        user.username = username
        user.email = email
        user.name = settings.phonefarm_operator_name or user.name
        user.hashed_password = hash_password(password)
        if user.role == RoleName.viewer:
            user.role = RoleName.operator
        return

    db.add(
        User(
            email=email,
            username=username,
            name=settings.phonefarm_operator_name or username,
            hashed_password=hash_password(password),
            role=RoleName.operator,
        )
    )


def _seed_profiles(db: Session) -> None:
    for profile in DEFAULT_PROFILES:
        existing = db.get(DeviceProfile, profile["id"])
        if existing:
            for key, value in profile.items():
                if key == "id":
                    continue
                setattr(existing, key, value)
        else:
            db.add(DeviceProfile(**profile))


def bootstrap(db: Session) -> None:
    if not db.query(User).filter(User.email == settings.phonefarm_admin_email).first():
        admin_username = "admin"
        db.add(
            User(
                email=settings.phonefarm_admin_email,
                username=admin_username,
                name=settings.phonefarm_admin_name,
                hashed_password=hash_password(settings.phonefarm_admin_password),
                role=RoleName.admin,
            )
        )

    _ensure_operator(db)

    if not db.query(Project).filter(Project.name == "default").first():
        db.add(Project(name="default", description="Default project"))

    _seed_profiles(db)

    if not db.query(Network).filter(Network.name == "phonefarm").first():
        db.add(
            Network(
                name="phonefarm",
                cidr="10.88.0.0/24",
                gateway="10.88.0.1",
                bridge="br-phonefarm",
            )
        )

    _ensure_lab_stub_image(db)
    seed_agents(db)

    db.commit()
