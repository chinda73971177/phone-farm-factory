from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .db import Base, SessionLocal, engine
from .routers import agents, auth, catalog, phones
from .services.bootstrap import bootstrap
from .services.schema_migrate import ensure_schema


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.assert_secure_enough()
    Base.metadata.create_all(bind=engine)
    ensure_schema(engine)
    db = SessionLocal()
    try:
        bootstrap(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Phone Farm Factory API",
    version="0.1.0",
    description="Control plane for Android cloud phones on KVM/Cuttlefish",
    lifespan=lifespan,
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(phones.router)
app.include_router(catalog.router)
app.include_router(agents.router)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "env": settings.phonefarm_env}
