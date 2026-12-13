from __future__ import annotations

import re
from datetime import datetime
from typing import Any

from pydantic import BaseModel, EmailStr, Field, field_validator

from .models import PhoneStatus, RoleName, TaskStatus

_PHONE_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$")
_PROJECT_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$")
_SAFE_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")

# Defaults mirrored by CreatePhonePage (compact suits 8 GiB nested Hyper-V).
DEFAULT_PHONE_PROFILE_ID = "fast"
DEFAULT_PHONE_PROJECT = "default"


def _reject_path_tokens(value: str, field: str) -> str:
    if ".." in value or "/" in value or "\\" in value:
        raise ValueError(f"{field} must not contain path separators")
    return value


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    id: str
    email: EmailStr
    username: str | None = None
    name: str
    role: RoleName
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class UserCreate(BaseModel):
    email: EmailStr
    username: str | None = Field(default=None, min_length=3, max_length=64)
    name: str
    password: str = Field(min_length=8)
    role: RoleName = RoleName.operator

    @field_validator("username")
    @classmethod
    def _username_ok(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return None
        value = v.strip().lower()
        if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{2,63}", value):
            raise ValueError("username must be 3–64 chars: letters, digits, . _ -")
        return value


class AuditLogOut(BaseModel):
    id: str
    actor_id: str | None = None
    action: str
    resource_type: str
    resource_id: str
    detail: dict
    created_at: datetime

    model_config = {"from_attributes": True}


class ProfileOut(BaseModel):
    id: str
    name: str
    cpus: int
    ram_mb: int
    disk_gb: int
    width: int
    height: int
    dpi: int
    description: str

    model_config = {"from_attributes": True}


class ImageOut(BaseModel):
    id: str
    name: str
    version: str
    arch: str
    path: str
    size_bytes: int
    created_at: datetime

    model_config = {"from_attributes": True}


class ImageCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    version: str = "local"
    arch: str = "x86_64"
    path: str

    @field_validator("path")
    @classmethod
    def validate_image_path(cls, value: str) -> str:
        path = value.strip()
        if not path:
            raise ValueError("Image path is required")
        if "\x00" in path:
            raise ValueError("Image path is invalid")
        # Catalog router still enforces images-root containment + existence.
        return path


class NetworkOut(BaseModel):
    id: str
    name: str
    cidr: str
    gateway: str
    bridge: str
    created_at: datetime

    model_config = {"from_attributes": True}


class PhoneCreate(BaseModel):
    name: str = Field(min_length=1, max_length=63)
    project: str = DEFAULT_PHONE_PROJECT
    image_id: str = Field(min_length=1, max_length=64)
    profile_id: str = DEFAULT_PHONE_PROFILE_ID
    network_id: str | None = None
    cpus: int | None = Field(default=None, ge=1, le=16)
    ram_mb: int | None = Field(default=None, ge=1024, le=32768)
    disk_gb: int | None = Field(default=None, ge=4, le=256)
    width: int | None = Field(default=None, ge=320, le=7680)
    height: int | None = Field(default=None, ge=320, le=7680)
    dpi: int | None = Field(default=None, ge=120, le=640)

    @field_validator("name")
    @classmethod
    def validate_phone_name(cls, value: str) -> str:
        name = value.strip()
        if not _PHONE_NAME_RE.fullmatch(name):
            raise ValueError("Phone name must match [A-Za-z0-9][A-Za-z0-9_-]{0,62}")
        return _reject_path_tokens(name, "Phone name")

    @field_validator("project")
    @classmethod
    def validate_project(cls, value: str) -> str:
        project = value.strip() or DEFAULT_PHONE_PROJECT
        if not _PROJECT_NAME_RE.fullmatch(project):
            raise ValueError("Project must match [A-Za-z0-9][A-Za-z0-9_-]{0,62}")
        return _reject_path_tokens(project, "Project")

    @field_validator("profile_id", "image_id")
    @classmethod
    def validate_safe_ids(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned or not _SAFE_ID_RE.fullmatch(cleaned):
            raise ValueError("ID must match [A-Za-z0-9][A-Za-z0-9_.-]{0,63}")
        return _reject_path_tokens(cleaned, "ID")

    @field_validator("network_id")
    @classmethod
    def validate_network_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        if not _SAFE_ID_RE.fullmatch(cleaned):
            raise ValueError("network_id must match [A-Za-z0-9][A-Za-z0-9_.-]{0,63}")
        return _reject_path_tokens(cleaned, "network_id")


class PhoneOut(BaseModel):
    id: str
    name: str
    status: PhoneStatus
    project_id: str | None
    owner_id: str | None
    image_id: str | None
    profile_id: str | None
    network_id: str | None
    cpus: int
    ram_mb: int
    disk_gb: int
    width: int
    height: int
    dpi: int
    home_dir: str
    adb_serial: str | None
    adb_port: int | None
    webrtc_port: int | None
    ip_address: str | None
    error: str | None
    meta: dict[str, Any]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class PhoneInputAction(BaseModel):
    """Fast ADB input — bypasses WebRTC touch latency for automation/control."""

    type: str  # tap|swipe|key|text|home|back|unlock
    x: int | None = None
    y: int | None = None
    x1: int | None = None
    y1: int | None = None
    x2: int | None = None
    y2: int | None = None
    duration_ms: int | None = 200
    keycode: str | None = None
    text: str | None = None


class PhoneInputBatch(BaseModel):
    actions: list[PhoneInputAction]


class PhoneBroadcastInput(BaseModel):
    """Send one input action to many phones (master → followers)."""

    phone_ids: list[str] = Field(min_length=1, max_length=64)
    action: PhoneInputAction
    # When set, tap/swipe coords are mapped from this display size onto each phone.
    source_width: int | None = Field(default=None, ge=1, le=7680)
    source_height: int | None = Field(default=None, ge=1, le=7680)


class PhoneBulkIds(BaseModel):
    """Bulk start/stop/reboot by phone id list."""

    phone_ids: list[str] = Field(min_length=1, max_length=64)


class TaskOut(BaseModel):
    id: str
    type: str
    phone_id: str | None
    status: TaskStatus
    message: str
    steps: list[Any]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class HostStatsOut(BaseModel):
    cpus: int | None
    mem_total_kb: int | None
    mem_available_kb: int | None
    disk_total_gb: float | None
    disk_free_gb: float | None
    kvm: bool
    cuttlefish: bool
    phone_counts: dict[str, int]


class ApkInstallRequest(BaseModel):
    # Path on the host/API server; uploads are handled by a separate endpoint.
    apk_path: str


class TapRequest(BaseModel):
    x: int
    y: int


class AgentOut(BaseModel):
    id: str
    name: str
    role: str
    purpose: str
    enabled: bool
    model_hint: str
    system_prompt: str
    tools: list[str]
    phone_create_steps: list[str]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AgentUpdate(BaseModel):
    enabled: bool
