from fastapi.testclient import TestClient


def test_login_with_admin_username(client: TestClient):
    resp = client.post(
        "/api/auth/login",
        data={"username": "admin", "password": "test-admin-password"},
    )
    assert resp.status_code == 200, resp.text
    assert "access_token" in resp.json()


def test_login_with_operator_username(client: TestClient, operator_factory, login):
    operator_factory("alice@example.com", "operator-password-1")
    token = login("alice", "operator-password-1")
    assert token

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    body = me.json()
    assert body["username"] == "alice"
    assert body["email"] == "alice@example.com"
