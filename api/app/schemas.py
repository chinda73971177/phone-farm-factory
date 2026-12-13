from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, EmailStr, Field

from .models import PhoneStatus, RoleName, TaskStatus


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    id: str
    email: EmailStr
    name: str
    role: RoleName
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class UserCreate(BaseModel):
    email: EmailStr
    name: str
    password: str = Field(min_length=8)
    role: RoleName = RoleName.operator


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
    name: str
    version: str = "local"
    arch: str = "x86_64"
    path: str


class NetworkOut(BaseModel):
    id: str
    name: str
    cidr: str
    gateway: str
    bridge: str
    created_at: datetime

    model_config = {"from_attributes": True}


class PhoneCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    project: str = "default"
    image_id: str
    profile_id: str = "compact"
    network_id: str | None = None
    cpus: int | None = Field(default=None, ge=1, le=16)
    ram_mb: int | None = Field(default=None, ge=1024, le=32768)
    disk_gb: int | None = Field(default=None, ge=4, le=256)
    width: int | None = None
    height: int | None = None
    dpi: int | None = None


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
