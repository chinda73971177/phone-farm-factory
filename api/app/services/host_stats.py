from __future__ import annotations

from pathlib import Path

from sqlalchemy.orm import Session

from ..models import Phone, RoleName, User
from .engine_bridge import engine_bridge


def collect_host_stats(db: Session, user: User | None = None) -> dict:
    facts = engine_bridge.host_facts()
    mem_total = None
    mem_available = None
    try:
        for line in Path("/proc/meminfo").read_text(encoding="utf-8").splitlines():
            if line.startswith("MemTotal:"):
                mem_total = int(line.split()[1])
            elif line.startswith("MemAvailable:"):
                mem_available = int(line.split()[1])
    except OSError:
        pass

    disk_total = disk_free = None
    try:
        import shutil

        total, _used, free = shutil.disk_usage("/")
        disk_total = round(total / (1024**3), 1)
        disk_free = round(free / (1024**3), 1)
    except OSError:
        pass

    q = db.query(Phone)
    if user is not None and user.role != RoleName.admin:
        q = q.filter(Phone.owner_id == user.id)
    phones = q.all()
    counts: dict[str, int] = {}
    for phone in phones:
        counts[phone.status.value] = counts.get(phone.status.value, 0) + 1
    counts["total"] = len(phones)

    return {
        "cpus": facts.get("cpus"),
        "mem_total_kb": mem_total,
        "mem_available_kb": mem_available,
        "disk_total_gb": disk_total,
        "disk_free_gb": disk_free,
        "kvm": bool(facts.get("kvm") or Path("/dev/kvm").exists()),
        "cuttlefish": bool(facts.get("launch_cvd") or facts.get("cvd")),
        "phone_counts": counts,
    }
