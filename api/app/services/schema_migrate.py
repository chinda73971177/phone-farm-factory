from __future__ import annotations

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine


def ensure_schema(engine: Engine) -> None:
    """Apply lightweight additive migrations for existing Postgres installs."""
    insp = inspect(engine)
    if "users" not in insp.get_table_names():
        return
    cols = {c["name"] for c in insp.get_columns("users")}
    dialect = engine.dialect.name
    with engine.begin() as conn:
        if "username" not in cols:
            if dialect == "sqlite":
                conn.execute(text("ALTER TABLE users ADD COLUMN username VARCHAR(64)"))
            else:
                conn.execute(text("ALTER TABLE users ADD COLUMN username VARCHAR(64)"))
        # Unique index — Postgres allows partial; SQLite gets a plain unique index.
        if dialect == "postgresql":
            conn.execute(
                text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username "
                    "ON users (username) WHERE username IS NOT NULL"
                )
            )
        else:
            try:
                conn.execute(
                    text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username)")
                )
            except Exception:
                pass
