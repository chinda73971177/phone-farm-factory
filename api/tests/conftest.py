from __future__ import annotations

import os
from collections.abc import Generator
from contextlib import asynccontextmanager

# Must set before app.config / app.db import settings.
os.environ.setdefault("PHONEFARM_ENV", "development")
os.environ.setdefault("PHONEFARM_SECRET_KEY", "pytest-secret-key-not-for-production")
os.environ.setdefault("PHONEFARM_ADMIN_EMAIL", "admin@example.com")
os.environ.setdefault("PHONEFARM_ADMIN_PASSWORD", "test-admin-password")
os.environ.setdefault("PHONEFARM_ADMIN_NAME", "Test Admin")
os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")
os.environ.setdefault("PHONEFARM_IMAGES_ROOT", os.path.join(os.path.dirname(__file__), "_tmp_images"))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models import AndroidImage, RoleName, User
from app.security import hash_password
from app.services.bootstrap import bootstrap


@pytest.fixture()
def db_engine(tmp_path, monkeypatch: pytest.MonkeyPatch):
    images_root = tmp_path / "images"
    images_root.mkdir()
    monkeypatch.setenv("PHONEFARM_IMAGES_ROOT", str(images_root))
    # Settings already loaded; patch attribute used by bootstrap stub image helper.
    monkeypatch.setattr("app.config.settings.phonefarm_images_root", str(images_root))
    monkeypatch.setattr("app.services.bootstrap.settings.phonefarm_images_root", str(images_root))

    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    seed = SessionLocal()
    try:
        bootstrap(seed)
        if not seed.query(AndroidImage).first():
            seed.add(
                AndroidImage(
                    name="test-image",
                    version="local",
                    arch="x86_64",
                    path=str(images_root / "test"),
                    size_bytes=1,
                )
            )
            seed.commit()
    finally:
        seed.close()

    yield engine, SessionLocal
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture()
def db_session(db_engine) -> Generator[Session, None, None]:
    _, SessionLocal = db_engine
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client(db_engine, monkeypatch: pytest.MonkeyPatch) -> Generator[TestClient, None, None]:
    engine, TestingSessionLocal = db_engine

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    # Worker threads import SessionLocal from app.db at call time.
    monkeypatch.setattr("app.db.SessionLocal", TestingSessionLocal)
    monkeypatch.setattr("app.db.engine", engine)
    monkeypatch.setattr("app.main.SessionLocal", TestingSessionLocal)
    monkeypatch.setattr("app.main.engine", engine)

    @asynccontextmanager
    async def _noop_lifespan(_: object):
        # Schema/bootstrap already applied in db_engine (avoids Postgres + lifespan kwarg).
        yield

    monkeypatch.setattr(app.router, "lifespan_context", _noop_lifespan)

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def admin_token(client: TestClient) -> str:
    resp = client.post(
        "/api/auth/login",
        data={"username": "admin@example.com", "password": "test-admin-password"},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


@pytest.fixture()
def test_image_id(db_session: Session) -> str:
    image = db_session.query(AndroidImage).first()
    assert image is not None
    return image.id


@pytest.fixture()
def operator_factory(db_session: Session):
    def _create(email: str, password: str = "operator-password-1") -> User:
        uname = email.split("@")[0].lower()
        user = User(
            email=email,
            username=uname,
            name=uname,
            hashed_password=hash_password(password),
            role=RoleName.operator,
        )
        db_session.add(user)
        db_session.commit()
        db_session.refresh(user)
        return user

    return _create


@pytest.fixture()
def login(client: TestClient):
    def _login(email: str, password: str) -> str:
        resp = client.post("/api/auth/login", data={"username": email, "password": password})
        assert resp.status_code == 200, resp.text
        return resp.json()["access_token"]

    return _login
