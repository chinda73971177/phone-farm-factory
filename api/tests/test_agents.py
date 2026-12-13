from __future__ import annotations

from fastapi.testclient import TestClient


EXPECTED_IDS = {
    "provision-planner",
    "capacity-guard",
    "image-registrar-assist",
    "create-smoke-tester",
    "console-health-checker",
}


def test_list_agents_requires_auth(client: TestClient) -> None:
    resp = client.get("/api/agents")
    assert resp.status_code == 401


def test_list_agents_seeded(client: TestClient, admin_token: str) -> None:
    resp = client.get("/api/agents", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200, resp.text
    rows = resp.json()
    assert len(rows) == 5
    assert {row["id"] for row in rows} == EXPECTED_IDS
    for row in rows:
        assert row["name"]
        assert row["role"]
        assert row["purpose"]
        assert isinstance(row["enabled"], bool)
        assert isinstance(row["model_hint"], str)
        assert row["system_prompt"]
        assert isinstance(row["tools"], list) and row["tools"]
        assert isinstance(row["phone_create_steps"], list) and row["phone_create_steps"]


def test_patch_agent_admin_only(
    client: TestClient,
    admin_token: str,
    operator_factory,
    login,
) -> None:
    operator_factory("ops@example.com")
    ops_token = login("ops@example.com", "operator-password-1")

    denied = client.patch(
        "/api/agents/capacity-guard",
        headers={"Authorization": f"Bearer {ops_token}"},
        json={"enabled": False},
    )
    assert denied.status_code == 403

    ok = client.patch(
        "/api/agents/capacity-guard",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"enabled": False},
    )
    assert ok.status_code == 200, ok.text
    assert ok.json()["enabled"] is False

    get_one = client.get(
        "/api/agents/capacity-guard",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert get_one.status_code == 200
    assert get_one.json()["enabled"] is False
