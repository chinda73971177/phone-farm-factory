from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    phonefarm_env: str = "development"
    phonefarm_secret_key: str = "dev-only-change-me"
    phonefarm_api_host: str = "0.0.0.0"
    phonefarm_api_port: int = 8000
    phonefarm_cors_origins: str = "http://localhost:5173,http://localhost:3000"
    database_url: str = "postgresql+psycopg://phonefarm:phonefarm@localhost:5432/phonefarm"
    phonefarm_root: str = "/opt/phonefarm"
    phonefarm_var: str = "/var/lib/phonefarm"
    phonefarm_admin_email: str = "admin@example.com"
    phonefarm_admin_password: str = "change-me-admin-password"
    phonefarm_admin_name: str = "Administrator"
    access_token_expire_minutes: int = 60 * 12

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.phonefarm_cors_origins.split(",") if o.strip()]


settings = Settings()
