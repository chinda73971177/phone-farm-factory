from __future__ import annotations

from sqlalchemy.orm import Session

from ..config import settings
from ..models import DeviceProfile, Network, Project, RoleName, User
from ..security import hash_password


DEFAULT_PROFILES = [
    {
        "id": "compact",
        "name": "Compact",
        "cpus": 2,
        "ram_mb": 1536,
        "disk_gb": 8,
        "width": 720,
        "height": 1280,
        "dpi": 320,
        "description": "Best default for nested Hyper-V / low-RAM hosts",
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
        "description": "Standard phone profile",
    },
]


def bootstrap(db: Session) -> None:
    if not db.query(User).filter(User.email == settings.phonefarm_admin_email).first():
        db.add(
            User(
                email=settings.phonefarm_admin_email,
                name=settings.phonefarm_admin_name,
                hashed_password=hash_password(settings.phonefarm_admin_password),
                role=RoleName.admin,
            )
        )

    if not db.query(Project).filter(Project.name == "default").first():
        db.add(Project(name="default", description="Default project"))

    for profile in DEFAULT_PROFILES:
        if not db.get(DeviceProfile, profile["id"]):
            db.add(DeviceProfile(**profile))

    if not db.query(Network).filter(Network.name == "phonefarm").first():
        db.add(
            Network(
                name="phonefarm",
                cidr="10.88.0.0/24",
                gateway="10.88.0.1",
                bridge="br-phonefarm",
            )
        )

    db.commit()
