from __future__ import annotations

import tempfile
import threading
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import AndroidImage, DeviceProfile, Phone, PhoneStatus, Project, RoleName, Task, TaskStatus, User
from ..schemas import (
    PhoneBroadcastInput,
    PhoneBulkIds,
    PhoneCreate,
    PhoneInputAction,
    PhoneInputBatch,
    PhoneOut,
    TaskOut,
)
from ..security import get_current_user, require_roles
from ..services.adb_input import AdbInputError, capture_screenshot, install_apk, run_action
from ..services.engine_bridge import engine_bridge

router = APIRouter(prefix="/api/phones", tags=["phones"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _can_access(user: User, phone: Phone) -> bool:
    if user.role == RoleName.admin:
        return True
    return phone.owner_id == user.id


def _require_adb_serial(phone: Phone) -> str:
    serial = phone.adb_serial or (f"127.0.0.1:{phone.adb_port}" if phone.adb_port else None)
    if not serial:
        raise HTTPException(status_code=409, detail="Phone has no ADB serial")
    return serial


def _active_phones_for_ids(db: Session, user: User, phone_ids: list[str]) -> list[Phone]:
    phones: list[Phone] = []
    for pid in phone_ids:
        phone = db.get(Phone, pid)
        if not phone or phone.status == PhoneStatus.deleted:
            raise HTTPException(status_code=404, detail=f"Phone not found: {pid}")
        if not _can_access(user, phone):
            raise HTTPException(status_code=403, detail=f"Forbidden: {pid}")
        if phone.status not in {PhoneStatus.running, PhoneStatus.booting}:
            raise HTTPException(status_code=409, detail=f"Phone not active: {phone.name}")
        phones.append(phone)
    return phones


def _scale_action(
    action: dict,
    *,
    source_w: int | None,
    source_h: int | None,
    target_w: int,
    target_h: int,
) -> dict:
    out = dict(action)
    if not source_w or not source_h or source_w <= 0 or source_h <= 0:
        return out
    sx = target_w / source_w
    sy = target_h / source_h
    for key in ("x", "x1", "x2"):
        if out.get(key) is not None:
            out[key] = int(round(int(out[key]) * sx))
    for key in ("y", "y1", "y2"):
        if out.get(key) is not None:
            out[key] = int(round(int(out[key]) * sy))
    return out


@router.get("", response_model=list[PhoneOut])
def list_phones(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Phone]:
    q = db.query(Phone).filter(Phone.status != PhoneStatus.deleted)
    if user.role != RoleName.admin:
        q = q.filter(Phone.owner_id == user.id)
    return q.order_by(Phone.created_at.desc()).all()


@router.post("/broadcast/input")
def broadcast_input(
    body: PhoneBroadcastInput,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> dict:
    """Mirror one input action onto many phones (master control)."""
    phones = _active_phones_for_ids(db, user, body.phone_ids)
    action = body.action.model_dump(exclude_none=True)
    results = []
    errors = []
    for phone in phones:
        serial = _require_adb_serial(phone)
        mapped = _scale_action(
            action,
            source_w=body.source_width,
            source_h=body.source_height,
            target_w=phone.width,
            target_h=phone.height,
        )
        try:
            results.append({"phone_id": phone.id, "name": phone.name, **run_action(serial, mapped)})
        except AdbInputError as exc:
            errors.append({"phone_id": phone.id, "name": phone.name, "error": str(exc)})
    return {"ok": len(errors) == 0, "results": results, "errors": errors}


@router.post("/broadcast/install")
async def broadcast_install(
    phone_ids: str = Form(...),
    apk: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> dict:
    """Install one APK onto many phones at once."""
    ids = [p.strip() for p in phone_ids.split(",") if p.strip()]
    if not ids:
        raise HTTPException(status_code=400, detail="phone_ids required")
    if not apk.filename or not apk.filename.lower().endswith(".apk"):
        raise HTTPException(status_code=400, detail="Upload a .apk file")
    phones = _active_phones_for_ids(db, user, ids)

    suffix = Path(apk.filename).suffix or ".apk"
    with tempfile.NamedTemporaryFile(prefix="phonefarm-", suffix=suffix, delete=False) as tmp:
        tmp_path = Path(tmp.name)
        while True:
            chunk = await apk.read(1024 * 1024)
            if not chunk:
                break
            tmp.write(chunk)

    results = []
    errors = []
    try:
        for phone in phones:
            serial = _require_adb_serial(phone)
            try:
                out = install_apk(serial, str(tmp_path))
                results.append({"phone_id": phone.id, "name": phone.name, "ok": True, "output": out})
            except AdbInputError as exc:
                errors.append({"phone_id": phone.id, "name": phone.name, "error": str(exc)})
    finally:
        tmp_path.unlink(missing_ok=True)

    return {"ok": len(errors) == 0, "results": results, "errors": errors}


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
                    profile_id=p.profile_id or "fast",
                    project=body.project,
                    cpus=p.cpus,
                    ram_mb=p.ram_mb,
                    disk_gb=p.disk_gb,
                    width=p.width,
                    height=p.height,
                    dpi=p.dpi,
                )
                engine_phone = result.get("phone", {})
                p.status = PhoneStatus(engine_phone.get("status", PhoneStatus.running.value))
                p.home_dir = engine_phone.get("home_dir", p.home_dir)
                p.adb_serial = engine_phone.get("adb_serial")
                p.adb_port = engine_phone.get("adb_port")
                p.webrtc_port = engine_phone.get("webrtc_port")
                p.ip_address = engine_phone.get("ip_address")
                meta = dict(engine_phone.get("metadata") or engine_phone.get("meta") or {})
                # Engine registry uses its own UUID; keep it so start/stop can resolve.
                if engine_phone.get("id"):
                    meta["engine_id"] = engine_phone["id"]
                p.meta = meta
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


def _apply_engine_start_result(phone: Phone, result: dict) -> None:
    phone.status = PhoneStatus(result.get("status", PhoneStatus.running.value))
    phone.error = result.get("error")
    meta = dict(phone.meta or {})
    if result.get("id"):
        meta["engine_id"] = result["id"]
    md = result.get("metadata") or result.get("meta") or {}
    for key in ("webrtc_device_id", "webrtc_url", "cvd_group", "cvd_instance"):
        if md.get(key):
            meta[key] = md[key]
    phone.meta = meta
    if result.get("adb_port"):
        phone.adb_port = result.get("adb_port")
    if result.get("adb_serial"):
        phone.adb_serial = result.get("adb_serial")
    if result.get("webrtc_port"):
        phone.webrtc_port = result.get("webrtc_port")


def _phones_for_bulk(db: Session, user: User, phone_ids: list[str]) -> list[Phone]:
    phones: list[Phone] = []
    for pid in phone_ids:
        phone = db.get(Phone, pid)
        if not phone or phone.status == PhoneStatus.deleted:
            raise HTTPException(status_code=404, detail=f"Phone not found: {pid}")
        if not _can_access(user, phone):
            raise HTTPException(status_code=403, detail=f"Forbidden: {pid}")
        phones.append(phone)
    return phones


def _bulk_power_async(phone_ids: list[str], actor_id: str, action: str) -> None:
    """Run start/stop/reboot in background so HTTP does not sit on 900s CVD boots."""
    from ..db import SessionLocal
    from ..services.audit import write_audit

    local = SessionLocal()
    try:
        for pid in phone_ids:
            phone = local.get(Phone, pid)
            if not phone or phone.status == PhoneStatus.deleted:
                continue
            phone.status = PhoneStatus.booting if action in {"start", "reboot"} else PhoneStatus.stopping
            phone.error = None
            phone.updated_at = _utcnow()
            local.commit()
            engine_id = (phone.meta or {}).get("engine_id") or phone.id
            try:
                if action == "start":
                    result = engine_bridge.start_phone(str(engine_id))
                    _apply_engine_start_result(phone, result)
                elif action == "reboot":
                    result = engine_bridge.reboot_phone(str(engine_id))
                    _apply_engine_start_result(phone, result)
                else:
                    result = engine_bridge.stop_phone(str(engine_id))
                    phone.status = PhoneStatus(result.get("status", PhoneStatus.stopped.value))
                    phone.error = None
                phone.updated_at = _utcnow()
                write_audit(
                    local,
                    action=f"phone.{action}",
                    actor_id=actor_id,
                    resource_type="phone",
                    resource_id=phone.id,
                    detail={"name": phone.name, "status": phone.status.value, "bulk": True},
                )
            except Exception as exc:  # noqa: BLE001
                phone.status = PhoneStatus.error
                phone.error = str(exc)
                phone.updated_at = _utcnow()
            local.commit()
    finally:
        local.close()


@router.post("/bulk/start")
def bulk_start_phones(
    body: PhoneBulkIds,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> dict:
    """Queue start for many phones (sequential background work — safer on nested KVM)."""
    phones = _phones_for_bulk(db, user, body.phone_ids)
    for phone in phones:
        phone.status = PhoneStatus.booting
        phone.error = None
        phone.updated_at = _utcnow()
    db.commit()
    ids = [p.id for p in phones]
    threading.Thread(target=_bulk_power_async, args=(ids, user.id, "start"), daemon=True).start()
    return {"ok": True, "accepted": True, "action": "start", "phone_ids": ids, "results": [], "errors": []}


@router.post("/bulk/stop")
def bulk_stop_phones(
    body: PhoneBulkIds,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> dict:
    phones = _phones_for_bulk(db, user, body.phone_ids)
    for phone in phones:
        phone.status = PhoneStatus.stopping
        phone.error = None
        phone.updated_at = _utcnow()
    db.commit()
    ids = [p.id for p in phones]
    threading.Thread(target=_bulk_power_async, args=(ids, user.id, "stop"), daemon=True).start()
    return {"ok": True, "accepted": True, "action": "stop", "phone_ids": ids, "results": [], "errors": []}


@router.post("/bulk/reboot")
def bulk_reboot_phones(
    body: PhoneBulkIds,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> dict:
    phones = _phones_for_bulk(db, user, body.phone_ids)
    for phone in phones:
        phone.status = PhoneStatus.booting
        phone.error = None
        phone.updated_at = _utcnow()
    db.commit()
    ids = [p.id for p in phones]
    threading.Thread(target=_bulk_power_async, args=(ids, user.id, "reboot"), daemon=True).start()
    return {"ok": True, "accepted": True, "action": "reboot", "phone_ids": ids, "results": [], "errors": []}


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
        engine_id = (phone.meta or {}).get("engine_id") or phone_id
        result = engine_bridge.start_phone(str(engine_id))
        _apply_engine_start_result(phone, result)
    except Exception as exc:  # noqa: BLE001
        phone.status = PhoneStatus.error
        phone.error = str(exc)
    phone.updated_at = _utcnow()
    from ..services.audit import write_audit

    write_audit(
        db,
        action="phone.start",
        actor_id=user.id,
        resource_type="phone",
        resource_id=phone.id,
        detail={"name": phone.name, "status": phone.status.value},
    )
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
        engine_id = (phone.meta or {}).get("engine_id") or phone_id
        result = engine_bridge.stop_phone(str(engine_id))
        phone.status = PhoneStatus(result.get("status", PhoneStatus.stopped.value))
    except Exception as exc:  # noqa: BLE001
        phone.status = PhoneStatus.error
        phone.error = str(exc)
    phone.updated_at = _utcnow()
    from ..services.audit import write_audit

    write_audit(
        db,
        action="phone.stop",
        actor_id=user.id,
        resource_type="phone",
        resource_id=phone.id,
        detail={"name": phone.name, "status": phone.status.value},
    )
    db.commit()
    db.refresh(phone)
    return phone


@router.post("/{phone_id}/reboot", response_model=PhoneOut)
def reboot_phone(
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
        engine_id = (phone.meta or {}).get("engine_id") or phone_id
        result = engine_bridge.reboot_phone(str(engine_id))
        _apply_engine_start_result(phone, result)
    except Exception as exc:  # noqa: BLE001
        phone.status = PhoneStatus.error
        phone.error = str(exc)
    phone.updated_at = _utcnow()
    from ..services.audit import write_audit

    write_audit(
        db,
        action="phone.reboot",
        actor_id=user.id,
        resource_type="phone",
        resource_id=phone.id,
        detail={"name": phone.name, "status": phone.status.value},
    )
    db.commit()
    db.refresh(phone)
    return phone


@router.post("/{phone_id}/status/sync")
def sync_phone_status(
    phone_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> dict:
    """Refresh registry status from live ADB / engine phone-status."""
    phone = db.get(Phone, phone_id)
    if not phone or phone.status == PhoneStatus.deleted:
        raise HTTPException(status_code=404, detail="Phone not found")
    if not _can_access(user, phone):
        raise HTTPException(status_code=403, detail="Forbidden")
    engine_id = (phone.meta or {}).get("engine_id") or phone_id
    try:
        live = engine_bridge.phone_status(str(engine_id))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    engine_phone = (live.get("phone") or {}) if isinstance(live, dict) else {}
    status_val = engine_phone.get("status")
    if status_val:
        try:
            phone.status = PhoneStatus(status_val)
        except ValueError:
            pass
    if engine_phone.get("adb_serial"):
        phone.adb_serial = engine_phone.get("adb_serial")
    if engine_phone.get("adb_port"):
        phone.adb_port = engine_phone.get("adb_port")
    if engine_phone.get("error") is not None:
        phone.error = engine_phone.get("error")
    phone.updated_at = _utcnow()
    db.commit()
    db.refresh(phone)
    return {"phone": PhoneOut.model_validate(phone).model_dump(mode="json"), "live": live.get("live") if isinstance(live, dict) else live}


@router.get("/{phone_id}/logs")
def phone_logs(
    phone_id: str,
    lines: int = 120,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    phone = db.get(Phone, phone_id)
    if not phone or phone.status == PhoneStatus.deleted:
        raise HTTPException(status_code=404, detail="Phone not found")
    if not _can_access(user, phone):
        raise HTTPException(status_code=403, detail="Forbidden")
    lines = max(20, min(int(lines or 120), 500))
    engine_id = (phone.meta or {}).get("engine_id") or phone_id
    try:
        return engine_bridge.phone_logs(str(engine_id), lines=lines)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{phone_id}/props")
def phone_props(
    phone_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Key Android getprop values for diagnostics."""
    from ..services.adb_input import AdbInputError, getprop

    phone = db.get(Phone, phone_id)
    if not phone or phone.status == PhoneStatus.deleted:
        raise HTTPException(status_code=404, detail="Phone not found")
    if not _can_access(user, phone):
        raise HTTPException(status_code=403, detail="Forbidden")
    serial = _require_adb_serial(phone)
    keys = [
        "sys.boot_completed",
        "ro.build.version.release",
        "ro.product.model",
        "ro.build.display.id",
        "dalvik.vm.heapsize",
        "ro.sf.lcd_density",
    ]
    props: dict[str, str] = {}
    try:
        for key in keys:
            try:
                props[key] = getprop(serial, key)
            except AdbInputError:
                props[key] = ""
    except AdbInputError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {"phone_id": phone.id, "adb_serial": serial, "props": props}


@router.get("/{phone_id}/endpoints")
def phone_endpoints(
    phone_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Multiple same-origin + host endpoints for faster console load / control."""
    phone = db.get(Phone, phone_id)
    if not phone or phone.status == PhoneStatus.deleted:
        raise HTTPException(status_code=404, detail="Phone not found")
    if not _can_access(user, phone):
        raise HTTPException(status_code=403, detail="Forbidden")
    meta = phone.meta or {}
    device_id = meta.get("webrtc_device_id")
    console = f"/devices/{device_id}/files/client.html" if device_id else None
    base = f"/api/phones/{phone.id}"
    return {
        "phone_id": phone.id,
        "adb_serial": phone.adb_serial,
        "webrtc_device_id": device_id,
        "endpoints": {
            "console": console,
            "console_alt_op": f"/op/devices/{device_id}/files/client.html" if device_id else None,
            "signaling_ws": f"/devices/{device_id}/connect" if device_id else None,
            "infra_config": "/infra_config",
            "device_list": "/devices",
            "polled_connections": "/polled_connections/",
            "webrtc_proxy": "/webrtc-proxy/",
            "operator_direct_http": "http://192.168.1.200:1080/",
            "operator_proxy_direct": "http://192.168.1.200:8446/",
            "input_api": f"{base}/input",
            "input_batch_api": f"{base}/input/batch",
            "screenshot": f"{base}/screenshot",
            "start": f"{base}/start",
            "stop": f"{base}/stop",
            "reboot": f"{base}/reboot",
            "status_sync": f"{base}/status/sync",
            "logs": f"{base}/logs",
            "props": f"{base}/props",
            "bulk_start": "/api/phones/bulk/start",
            "bulk_stop": "/api/phones/bulk/stop",
            "bulk_reboot": "/api/phones/bulk/reboot",
        },
    }


@router.get("/{phone_id}/screenshot")
def phone_screenshot(
    phone_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    """Live PNG frame via ADB screencap — used for Phone Farm card previews."""
    phone = db.get(Phone, phone_id)
    if not phone or phone.status == PhoneStatus.deleted:
        raise HTTPException(status_code=404, detail="Phone not found")
    if not _can_access(user, phone):
        raise HTTPException(status_code=403, detail="Forbidden")
    if phone.status not in {PhoneStatus.running, PhoneStatus.booting}:
        raise HTTPException(status_code=409, detail="Phone is not active")
    serial = _require_adb_serial(phone)
    try:
        png = capture_screenshot(serial)
    except AdbInputError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return Response(
        content=png,
        media_type="image/png",
        headers={
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "X-Phone-Id": phone.id,
        },
    )


@router.post("/{phone_id}/input")
def phone_input(
    phone_id: str,
    body: PhoneInputAction,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> dict:
    """Low-latency ADB input (tap/swipe/key/home/back/unlock)."""
    phone = db.get(Phone, phone_id)
    if not phone or phone.status == PhoneStatus.deleted:
        raise HTTPException(status_code=404, detail="Phone not found")
    if not _can_access(user, phone):
        raise HTTPException(status_code=403, detail="Forbidden")
    serial = _require_adb_serial(phone)
    try:
        return run_action(serial, body.model_dump(exclude_none=True))
    except AdbInputError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/{phone_id}/input/batch")
def phone_input_batch(
    phone_id: str,
    body: PhoneInputBatch,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin, RoleName.operator)),
) -> dict:
    phone = db.get(Phone, phone_id)
    if not phone or phone.status == PhoneStatus.deleted:
        raise HTTPException(status_code=404, detail="Phone not found")
    if not _can_access(user, phone):
        raise HTTPException(status_code=403, detail="Forbidden")
    serial = _require_adb_serial(phone)
    results = []
    try:
        for action in body.actions:
            results.append(run_action(serial, action.model_dump(exclude_none=True)))
    except AdbInputError as exc:
        raise HTTPException(status_code=502, detail={"error": str(exc), "completed": results}) from exc
    return {"ok": True, "results": results}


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
        engine_id = (phone.meta or {}).get("engine_id") or phone_id
        engine_bridge.delete_phone(str(engine_id))
    except Exception:  # noqa: BLE001
        pass
    phone.status = PhoneStatus.deleted
    phone.updated_at = _utcnow()
    db.commit()
    return {"deleted": phone_id}
