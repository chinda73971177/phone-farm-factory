from __future__ import annotations

import time
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.schemas import PhoneCreate


class TestPhoneCreateValidation:
    def test_rejects_path_traversal_names(self) -> None:
        bad_names = [
            "../evil",
            "..\\evil",
            "foo/bar",
            "foo\\bar",
            "../../etc/passwd",
            "a/../b",
        ]
        for name in bad_names:
            with pytest.raises(ValidationError) as exc:
                PhoneCreate(name=name, image_id="img-1", profile_id="compact")
            assert "name" in str(exc.value).lower() or "phone name" in str(exc.value).lower()

    def test_accepts_safe_names(self) -> None:
        phone = PhoneCreate(name="demo-phone_01", image_id="img-1", profile_id="compact")
        assert phone.name == "demo-phone_01"
        assert phone.project == "default"


def test_api_rejects_path_traversal_name(
    client: TestClient, admin_token: str, test_image_id: str
) -> None:
    resp = client.post(
        "/api/phones",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "name": "../evil",
            "image_id": test_image_id,
            "profile_id": "compact",
        },
    )
    assert resp.status_code == 422


def test_login_and_create_phone_happy_path(
    client: TestClient, admin_token: str, test_image_id: str
) -> None:
    mock_result = {
        "phone": {
            "status": "running",
            "home_dir": "/var/lib/phonefarm/phones/demo-happy",
            "adb_serial": "127.0.0.1:6520",
            "adb_port": 6520,
            "webrtc_port": 8443,
            "ip_address": "10.88.0.2",
            "meta": {"source": "mock"},
        },
        "task": {"steps": [{"name": "engine_create", "ok": True}]},
    }

    with patch("app.routers.phones.engine_bridge.create_phone", return_value=mock_result) as create_mock:
        resp = client.post(
            "/api/phones",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={
                "name": "demo-happy",
                "image_id": test_image_id,
                "profile_id": "compact",
            },
        )
        assert resp.status_code == 200, resp.text
        task = resp.json()
        assert task["type"] == "create_phone"
        assert task["status"] in {"running", "succeeded", "failed", "pending"}
        assert task["phone_id"]
        task_id = task["id"]
        phone_id = task["phone_id"]

        # Worker thread should finish quickly with the mock.
        deadline = time.time() + 5
        final = None
        while time.time() < deadline:
            poll = client.get(
                f"/api/tasks/{task_id}",
                headers={"Authorization": f"Bearer {admin_token}"},
            )
            assert poll.status_code == 200
            final = poll.json()
            if final["status"] in {"succeeded", "failed"}:
                break
            time.sleep(0.05)

        assert final is not None
        assert final["status"] == "succeeded"
        assert final["message"] == "phone created"
        create_mock.assert_called()

        phones = client.get("/api/phones", headers={"Authorization": f"Bearer {admin_token}"})
        assert phones.status_code == 200
        match = [p for p in phones.json() if p["id"] == phone_id]
        assert len(match) == 1
        assert match[0]["name"] == "demo-happy"
        assert match[0]["status"] == "running"
        assert match[0]["profile_id"] == "compact"


def test_task_ownership_scoping(
    client: TestClient,
    operator_factory,
    login,
    test_image_id: str,
) -> None:
    operator_factory("alice@example.com", "alice-password-1")
    operator_factory("bob@example.com", "bob-password-1")
    alice_token = login("alice@example.com", "alice-password-1")
    bob_token = login("bob@example.com", "bob-password-1")

    mock_result = {
        "phone": {
            "status": "running",
            "home_dir": "/var/lib/phonefarm/phones/alice-phone",
            "adb_serial": None,
            "adb_port": None,
            "webrtc_port": None,
            "ip_address": None,
            "meta": {},
        },
        "task": {"steps": []},
    }

    with patch("app.routers.phones.engine_bridge.create_phone", return_value=mock_result):
        created = client.post(
            "/api/phones",
            headers={"Authorization": f"Bearer {alice_token}"},
            json={
                "name": "alice-phone",
                "image_id": test_image_id,
                "profile_id": "compact",
            },
        )
        assert created.status_code == 200, created.text
        task_id = created.json()["id"]
        phone_id = created.json()["phone_id"]

        # Wait until phone row is owned/visible to Alice.
        deadline = time.time() + 5
        while time.time() < deadline:
            alice_phones = client.get("/api/phones", headers={"Authorization": f"Bearer {alice_token}"})
            if any(p["id"] == phone_id for p in alice_phones.json()):
                break
            time.sleep(0.05)

    alice_task = client.get(f"/api/tasks/{task_id}", headers={"Authorization": f"Bearer {alice_token}"})
    assert alice_task.status_code == 200
    assert alice_task.json()["id"] == task_id

    bob_task = client.get(f"/api/tasks/{task_id}", headers={"Authorization": f"Bearer {bob_token}"})
    assert bob_task.status_code == 404

    bob_phones = client.get("/api/phones", headers={"Authorization": f"Bearer {bob_token}"})
    assert bob_phones.status_code == 200
    assert all(p["id"] != phone_id for p in bob_phones.json())

    bob_tasks = client.get("/api/tasks", headers={"Authorization": f"Bearer {bob_token}"})
    assert bob_tasks.status_code == 200
    assert all(t["id"] != task_id for t in bob_tasks.json())
