from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import AndroidImage, DeviceProfile, Network, RoleName, User
from ..schemas import HostStatsOut, ImageCreate, ImageOut, NetworkOut, ProfileOut, TaskOut, UserCreate, UserOut
from ..security import get_current_user, hash_password, require_roles
from ..services.host_stats import collect_host_stats
from ..models import Task

router = APIRouter(tags=["catalog"])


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
    path = Path(body.path)
    if not path.exists():
        raise HTTPException(status_code=400, detail=f"Image path does not exist: {body.path}")
    size = 0
    if path.is_file():
        size = path.stat().st_size
    elif path.is_dir():
        size = sum(p.stat().st_size for p in path.rglob("*") if p.is_file())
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
    _ = user
    return db.query(Task).order_by(Task.created_at.desc()).limit(100).all()


@router.get("/api/tasks/{task_id}", response_model=TaskOut)
def get_task(task_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> Task:
    _ = user
    task = db.get(Task, task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


@router.get("/api/monitoring/host", response_model=HostStatsOut)
def host_stats(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    _ = user
    return collect_host_stats(db)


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
    created = User(
        email=body.email,
        name=body.name,
        hashed_password=hash_password(body.password),
        role=body.role,
    )
    db.add(created)
    db.commit()
    db.refresh(created)
    return created
