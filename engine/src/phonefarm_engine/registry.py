from __future__ import annotations

import json
import threading
from pathlib import Path

from .models import PhoneInstance, TaskRecord
from .settings import settings


class JsonRegistry:
    """Simple on-disk registry used by the host engine before/alongside PostgreSQL."""

    def __init__(self, path: Path | None = None) -> None:
        self.path = path or settings.registry_path
        self._lock = threading.Lock()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if not self.path.exists():
            self._write({"phones": {}, "tasks": {}})

    def _read(self) -> dict:
        with self.path.open("r", encoding="utf-8") as fh:
            return json.load(fh)

    def _write(self, data: dict) -> None:
        tmp = self.path.with_suffix(".tmp")
        with tmp.open("w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=2, default=str)
        tmp.replace(self.path)

    def list_phones(self) -> list[PhoneInstance]:
        with self._lock:
            data = self._read()
            return [PhoneInstance.model_validate(v) for v in data.get("phones", {}).values()]

    def get_phone(self, phone_id: str) -> PhoneInstance | None:
        with self._lock:
            raw = self._read().get("phones", {}).get(phone_id)
            return PhoneInstance.model_validate(raw) if raw else None

    def upsert_phone(self, phone: PhoneInstance) -> PhoneInstance:
        with self._lock:
            data = self._read()
            data.setdefault("phones", {})[phone.id] = phone.model_dump(mode="json")
            self._write(data)
            return phone

    def delete_phone(self, phone_id: str) -> None:
        with self._lock:
            data = self._read()
            data.get("phones", {}).pop(phone_id, None)
            self._write(data)

    def upsert_task(self, task: TaskRecord) -> TaskRecord:
        with self._lock:
            data = self._read()
            data.setdefault("tasks", {})[task.id] = task.model_dump(mode="json")
            self._write(data)
            return task

    def get_task(self, task_id: str) -> TaskRecord | None:
        with self._lock:
            raw = self._read().get("tasks", {}).get(task_id)
            return TaskRecord.model_validate(raw) if raw else None

    def list_tasks(self) -> list[TaskRecord]:
        with self._lock:
            data = self._read()
            return [TaskRecord.model_validate(v) for v in data.get("tasks", {}).values()]


registry = JsonRegistry()
