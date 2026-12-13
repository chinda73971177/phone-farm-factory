from __future__ import annotations

import threading
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import AndroidImage, DeviceProfile, Phone, PhoneStatus, Project, RoleName, Task, TaskStatus, User
from ..schemas import PhoneCreate, PhoneOut, TaskOut
from ..security import get_current_user, require_roles
from ..services.engine_bridge import engine_bridge

router = APIRouter(prefix="/api/phones", tags=["phones"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _can_access(user: User, phone: Phone) -> bool:
    if user.role == RoleName.admin:
        return True
    return phone.owner_id == user.id


@router.get("", response_model=list[PhoneOut])
def list_phones(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Phone]:
    q = db.query(Phone).filter(Phone.status != PhoneStatus.deleted)
    if user.role != RoleName.admin:
        q = q.filter(Phone.owner_id == user.id)
    return q.order_by(Phone.created_at.desc()).all()


@router.get("/{phone_id}", response_model=PhoneOut)
def get_phone(
    phone_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Phone:
    phone = db.get(Phone, phone_id)
    if not phone or phone.status == PhoneStatus.deleted:
        raise HTTPException(status_code=404, detail="Phone not found")
    if not _can_access(user, phone):
        raise HTTPException(status_code=403, detail="Forbidden")
    return phone


@router.post("", response_model=TaskOut)
def create_phone(
    body: PhoneCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> Task:
    image = db.get(AndroidImage, body.image_id)
    if not image:
        raise HTTPException(status_code=400, detail="Unknown Android image")
    profile = db.get(DeviceProfile, body.profile_id)
    if not profile:
        raise HTTPException(status_code=400, detail="Unknown device profile")

    project = db.query(Project).filter(Project.name == body.project).first()
    if not project:
        project = Project(name=body.project)
        db.add(project)
        db.flush()

    phone = Phone(
        name=body.name,
        project_id=project.id,
        owner_id=user.id,
        image_id=image.id,
        profile_id=profile.id,
        network_id=body.network_id,
        cpus=body.cpus or profile.cpus,
        ram_mb=body.ram_mb or profile.ram_mb,
        disk_gb=body.disk_gb or profile.disk_gb,
        width=body.width or profile.width,
        height=body.height or profile.height,
        dpi=body.dpi or profile.dpi,
        status=PhoneStatus.creating,
    )
    db.add(phone)
    task = Task(type="create_phone", status=TaskStatus.running, message="queued", phone_id=None)
    db.add(task)
    db.commit()
    db.refresh(phone)
    db.refresh(task)
    task.phone_id = phone.id
    db.commit()

    def worker(phone_id: str, task_id: str) -> None:
        from ..db import SessionLocal

        local = SessionLocal()
        try:
            p = local.get(Phone, phone_id)
            t = local.get(Task, task_id)
            if not p or not t:
                return
            t.steps = [{"name": "engine_create", "at": _utcnow().isoformat()}]
            t.message = "calling host engine"
            local.commit()
            try:
                result = engine_bridge.create_phone(
                    name=p.name,
                    image_id=p.image_id or "",
                    profile_id=p.profile_id or "compact",
                    project=body.project,
                    cpus=p.cpus,
                    ram_mb=p.ram_mb,
                    disk_gb=p.disk_gb,
                )
                engine_phone = result.get("phone", {})
                p.status = PhoneStatus(engine_phone.get("status", PhoneStatus.running.value))
                p.home_dir = engine_phone.get("home_dir", p.home_dir)
                p.adb_serial = engine_phone.get("adb_serial")
                p.adb_port = engine_phone.get("adb_port")
                p.webrtc_port = engine_phone.get("webrtc_port")
                p.ip_address = engine_phone.get("ip_address")
                p.meta = engine_phone.get("metadata") or engine_phone.get("meta") or {}
                p.error = engine_phone.get("error")
                p.updated_at = _utcnow()
                t.status = TaskStatus.succeeded
                t.message = "phone created"
                t.steps = result.get("task", {}).get("steps", t.steps)
            except Exception as exc:  # noqa: BLE001
                p.status = PhoneStatus.error
                p.error = str(exc)
                p.updated_at = _utcnow()
                t.status = TaskStatus.failed
                t.message = str(exc)
            t.updated_at = _utcnow()
            local.commit()
        finally:
            local.close()

    threading.Thread(target=worker, args=(phone.id, task.id), daemon=True).start()
    db.refresh(task)
    return task


@router.post("/{phone_id}/start", response_model=PhoneOut)
def start_phone(
    phone_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> Phone:
    phone = db.get(Phone, phone_id)
    if not phone:
        raise HTTPException(status_code=404, detail="Phone not found")
    if not _can_access(user, phone):
        raise HTTPException(status_code=403, detail="Forbidden")
    try:
        result = engine_bridge.start_phone(phone_id)
        phone.status = PhoneStatus(result.get("status", PhoneStatus.running.value))
        phone.error = result.get("error")
    except Exception as exc:  # noqa: BLE001
        phone.status = PhoneStatus.error
        phone.error = str(exc)
    phone.updated_at = _utcnow()
    db.commit()
    db.refresh(phone)
    return phone


@router.post("/{phone_id}/stop", response_model=PhoneOut)
def stop_phone(
    phone_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> Phone:
    phone = db.get(Phone, phone_id)
    if not phone:
        raise HTTPException(status_code=404, detail="Phone not found")
    if not _can_access(user, phone):
        raise HTTPException(status_code=403, detail="Forbidden")
    try:
        result = engine_bridge.stop_phone(phone_id)
        phone.status = PhoneStatus(result.get("status", PhoneStatus.stopped.value))
    except Exception as exc:  # noqa: BLE001
        phone.status = PhoneStatus.error
        phone.error = str(exc)
    phone.updated_at = _utcnow()
    db.commit()
    db.refresh(phone)
    return phone


@router.delete("/{phone_id}")
def delete_phone(
    phone_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> dict:
    phone = db.get(Phone, phone_id)
    if not phone:
        raise HTTPException(status_code=404, detail="Phone not found")
    if not _can_access(user, phone):
        raise HTTPException(status_code=403, detail="Forbidden")
    try:
        engine_bridge.delete_phone(phone_id)
    except Exception:  # noqa: BLE001
        pass
    phone.status = PhoneStatus.deleted
    phone.updated_at = _utcnow()
    db.commit()
    return {"deleted": phone_id}
