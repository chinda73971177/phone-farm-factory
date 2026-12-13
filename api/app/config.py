from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


_DEFAULT_SECRET = "dev-only-change-me"
_DEFAULT_ADMIN_PASSWORD = "change-me-admin-password"
_DEFAULT_DATABASE_URL = "postgresql+psycopg://phonefarm:phonefarm@localhost:5432/phonefarm"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    phonefarm_env: str = "development"
    phonefarm_secret_key: str = _DEFAULT_SECRET
    phonefarm_api_host: str = "0.0.0.0"
    phonefarm_api_port: int = 8000
    phonefarm_cors_origins: str = "http://localhost:5173,http://localhost:3000"
    database_url: str = _DEFAULT_DATABASE_URL
    phonefarm_root: str = "/opt/phonefarm"
    phonefarm_var: str = "/var/lib/phonefarm"
    phonefarm_admin_email: str = "admin@example.com"
    phonefarm_admin_password: str = _DEFAULT_ADMIN_PASSWORD
    phonefarm_admin_name: str = "Administrator"
    # Optional lab operator (login with username). Password only via env — never commit it.
    phonefarm_operator_username: str = "zidane"
    phonefarm_operator_email: str = "zidane@example.com"
    phonefarm_operator_name: str = "Zidane"
    phonefarm_operator_password: str = ""
    access_token_expire_minutes: int = 60 * 12
    phonefarm_images_root: str = "/opt/phonefarm/images"

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.phonefarm_cors_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.phonefarm_env.lower() in {"production", "prod"}

    def assert_secure_enough(self) -> None:
        """Refuse insecure defaults outside explicit development."""
        if not self.is_production and self.phonefarm_env.lower() == "development":
            return
        problems: list[str] = []
        if self.phonefarm_secret_key in {_DEFAULT_SECRET, "", "change-me-to-a-long-random-string"}:
            problems.append("PHONEFARM_SECRET_KEY is still a default/placeholder")
        if self.phonefarm_admin_password in {_DEFAULT_ADMIN_PASSWORD, "change-me-admin-password"}:
            problems.append("PHONEFARM_ADMIN_PASSWORD is still a default/placeholder")
        if "phonefarm:phonefarm@" in self.database_url or "change-me-db-password" in self.database_url:
            problems.append("DATABASE_URL still uses a weak/default password")
        if problems:
            raise RuntimeError(
                "Refusing to start with insecure defaults: " + "; ".join(problems)
            )


settings = Settings()
