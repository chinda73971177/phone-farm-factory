from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Any
from uuid import uuid4

from pydantic import BaseModel, Field


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class PhoneStatus(str, Enum):
    creating = "creating"
    stopped = "stopped"
    starting = "starting"
    booting = "booting"
    running = "running"
    stopping = "stopping"
    error = "error"
    deleted = "deleted"


class DeviceProfile(BaseModel):
    id: str
    name: str
    cpus: int = 2
    ram_mb: int = 2048
    disk_gb: int = 8
    width: int = 720
    height: int = 1280
    dpi: int = 320
    description: str = ""


class AndroidImage(BaseModel):
    id: str
    name: str
    version: str
    arch: str = "x86_64"
    path: str
    size_bytes: int = 0
    created_at: datetime = Field(default_factory=utcnow)


class PhoneSpec(BaseModel):
    name: str
    image_id: str
    profile_id: str = "fast"
    cpus: int | None = None
    ram_mb: int | None = None
    disk_gb: int | None = None
    width: int | None = None
    height: int | None = None
    dpi: int | None = None
    project: str = "default"


class PhoneInstance(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    name: str
    project: str = "default"
    status: PhoneStatus = PhoneStatus.creating
    image_id: str
    profile_id: str
    cpus: int
    ram_mb: int
    disk_gb: int
    width: int
    height: int
    dpi: int
    home_dir: str
    adb_serial: str | None = None
    adb_port: int | None = None
    webrtc_port: int | None = None
    ip_address: str | None = None
    error: str | None = None
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)
    metadata: dict[str, Any] = Field(default_factory=dict)


class TaskStatus(str, Enum):
    pending = "pending"
    running = "running"
    succeeded = "succeeded"
    failed = "failed"


class TaskRecord(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    type: str
    phone_id: str | None = None
    status: TaskStatus = TaskStatus.pending
    message: str = ""
    steps: list[dict[str, Any]] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


# Keep in sync with api/app/services/bootstrap.py. Fast is the create default.
DEFAULT_PROFILES = [
    DeviceProfile(
        id="fast",
        name="Fast",
        cpus=2,
        ram_mb=2048,
        disk_gb=8,
        width=480,
        height=854,
        dpi=160,
        description="Snappy default (480p, 2 GiB) — best responsiveness on nested Hyper-V",
    ),
    DeviceProfile(
        id="compact",
        name="Compact",
        cpus=2,
        ram_mb=1536,
        disk_gb=8,
        width=720,
        height=1280,
        dpi=320,
        description="Balanced 720p phone (≈1.5 GiB)",
    ),
    DeviceProfile(
        id="pixel-like",
        name="Pixel-like",
        cpus=2,
        ram_mb=2048,
        disk_gb=8,
        width=1080,
        height=1920,
        dpi=420,
        description="Standard phone profile (1080p, 2 GiB)",
    ),
    DeviceProfile(
        id="high-dpi",
        name="High-DPI",
        cpus=2,
        ram_mb=2048,
        disk_gb=10,
        width=1440,
        height=3120,
        dpi=560,
        description="Tall high-density phone display for UI/layout testing",
    ),
    DeviceProfile(
        id="tablet-like",
        name="Tablet-like",
        cpus=3,
        ram_mb=3072,
        disk_gb=16,
        width=1200,
        height=1920,
        dpi=280,
        description="Tablet form factor; needs more host RAM than compact",
    ),
]
