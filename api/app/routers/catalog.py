from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import AndroidImage, AuditLog, DeviceProfile, Network, Phone, RoleName, Task, User
from ..schemas import (
    AuditLogOut,
    HostStatsOut,
    ImageCreate,
    ImageOut,
    NetworkOut,
    ProfileOut,
    TaskOut,
    UserCreate,
    UserOut,
)
from ..security import get_current_user, hash_password, require_roles
from ..services.host_stats import collect_host_stats

router = APIRouter(tags=["catalog"])


def _owned_phone_ids(db: Session, user: User) -> set[str]:
    rows = db.query(Phone.id).filter(Phone.owner_id == user.id).all()
    return {row[0] for row in rows}


def _assert_image_path(raw: str) -> Path:
    root = Path(settings.phonefarm_images_root).resolve()
    path = Path(raw).expanduser().resolve()
    if not path.is_relative_to(root):
        raise HTTPException(
            status_code=400,
            detail=f"Image path must be under {root}",
        )
    if not path.exists():
        raise HTTPException(status_code=400, detail=f"Image path does not exist: {raw}")
    return path


@router.get("/api/profiles", response_model=list[ProfileOut])
def list_profiles(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[DeviceProfile]:
    _ = user
    return db.query(DeviceProfile).order_by(DeviceProfile.name).all()


@router.get("/api/images", response_model=list[ImageOut])
def list_images(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[AndroidImage]:
    _ = user
    return db.query(AndroidImage).order_by(AndroidImage.created_at.desc()).all()


@router.post("/api/images", response_model=ImageOut)
def create_image(
    body: ImageCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> AndroidImage:
    _ = user
    path = _assert_image_path(body.path)
    size = 0
    if path.is_file():
        size = path.stat().st_size
    elif path.is_dir():
        # Cheap size estimate only — never walk multi‑GB CF trees (that can 500 the API).
        try:
            size = sum(p.stat().st_size for p in path.glob("*.img") if p.is_file())
        except OSError:
            size = 0
    image = AndroidImage(name=body.name, version=body.version, arch=body.arch, path=str(path), size_bytes=size)
    db.add(image)
    db.commit()
    db.refresh(image)
    return image


@router.get("/api/networks", response_model=list[NetworkOut])
def list_networks(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[Network]:
    _ = user
    return db.query(Network).order_by(Network.name).all()


@router.get("/api/tasks", response_model=list[TaskOut])
def list_tasks(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[Task]:
    q = db.query(Task).order_by(Task.created_at.desc())
    if user.role != RoleName.admin:
        owned = _owned_phone_ids(db, user)
        if not owned:
            return []
        q = q.filter(Task.phone_id.in_(owned))
    return q.limit(100).all()


@router.get("/api/tasks/{task_id}", response_model=TaskOut)
def get_task(task_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> Task:
    task = db.get(Task, task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    if user.role != RoleName.admin:
        if not task.phone_id or task.phone_id not in _owned_phone_ids(db, user):
            raise HTTPException(status_code=404, detail="Task not found")
    return task


@router.get("/api/monitoring/host", response_model=HostStatsOut)
def host_stats(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    return collect_host_stats(db, user=user)


@router.get("/api/audit", response_model=list[AuditLogOut])
def list_audit(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> list[AuditLog]:
    q = db.query(AuditLog).order_by(AuditLog.created_at.desc())
    if user.role != RoleName.admin:
        q = q.filter(AuditLog.actor_id == user.id)
    return q.limit(200).all()


@router.get("/api/users", response_model=list[UserOut])
def list_users(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin)),
) -> list[User]:
    _ = user
    return db.query(User).order_by(User.created_at.desc()).all()


@router.post("/api/users", response_model=UserOut)
def create_user(
    body: UserCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin)),
) -> User:
    _ = user
    if db.query(User).filter(User.email == body.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    if body.username and db.query(User).filter(User.username == body.username).first():
        raise HTTPException(status_code=400, detail="Username already registered")
    created = User(
        email=body.email,
        username=body.username,
        name=body.name,
        hashed_password=hash_password(body.password),
        role=body.role,
    )
    db.add(created)
    db.commit()
    db.refresh(created)
    return created
