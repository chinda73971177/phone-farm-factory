from __future__ import annotations

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class EngineSettings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="PHONEFARM_", env_file=".env", extra="ignore")

    root: Path = Path("/opt/phonefarm")
    var: Path = Path("/var/lib/phonefarm")
    engine_mode: str = "cuttlefish"
    default_cpus: int = 2
    default_ram_mb: int = 2048
    default_disk_gb: int = 8
    ovs_br: str = "br-phonefarm"
    net: str = "10.88.0.0/24"
    gw: str = "10.88.0.1"
    mgmt_iface: str = "eth0"
    adb_bin: str = "adb"
    launch_cvd_bin: str = "launch_cvd"
    cvd_bin: str = "cvd"

    @property
    def images_dir(self) -> Path:
        return self.root / "images"

    @property
    def phones_dir(self) -> Path:
        return self.var / "phones"

    @property
    def snapshots_dir(self) -> Path:
        return self.root / "snapshots"

    @property
    def logs_dir(self) -> Path:
        return self.root / "logs"

    @property
    def registry_path(self) -> Path:
        return self.var / "phones" / "registry.json"


settings = EngineSettings()
