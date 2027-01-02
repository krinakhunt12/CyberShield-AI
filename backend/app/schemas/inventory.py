"""Device inventory reported by the agent. Untrusted input: every string and list is bounded."""
from datetime import datetime

from pydantic import Field

from app.schemas.common import StrictModel


def Text(limit: int = 200):
    return Field(default="", max_length=limit)


class OsInfo(StrictModel):
    name: str = Text()
    version: str = Text(64)
    build: str = Text(64)
    architecture: str = Text(32)
    boot_time: datetime | None = None


class HardwareInfo(StrictModel):
    manufacturer: str = Text()
    model: str = Text()
    bios_version: str = Text()
    cpu_model: str = Text()
    cpu_cores: int | None = Field(default=None, ge=0, le=4096)
    cpu_threads: int | None = Field(default=None, ge=0, le=8192)
    cpu_mhz: int | None = Field(default=None, ge=0, le=100_000)
    ram_total_bytes: int = Field(default=0, ge=0)
    swap_total_bytes: int = Field(default=0, ge=0)
    battery_percent: float | None = Field(default=None, ge=0, le=100)
    on_ac_power: bool | None = None


class DiskInfo(StrictModel):
    mount: str = Field(max_length=120)
    filesystem: str = Text(32)
    total_bytes: int = Field(ge=0)
    used_bytes: int = Field(ge=0)
    removable: bool = False


class AdapterInfo(StrictModel):
    name: str = Field(max_length=120)
    up: bool = False
    speed_mbps: int = Field(default=0, ge=0)
    mac: str = Text(32)
    addresses: list[str] = Field(default_factory=list, max_length=16)


class UserSession(StrictModel):
    name: str = Field(max_length=120)
    started: datetime | None = None


class SecurityInfo(StrictModel):
    """None means the agent could not read the setting (never guessed)."""

    firewall_enabled: bool | None = None
    antivirus_realtime: bool | None = None
    secure_boot: bool | None = None
    uac_enabled: bool | None = None
    rdp_enabled: bool | None = None


class SoftwareInfo(StrictModel):
    name: str = Field(max_length=200)
    version: str = Text(64)
    publisher: str = Text(120)


class InventoryIn(StrictModel):
    os: OsInfo = Field(default_factory=OsInfo)
    hardware: HardwareInfo = Field(default_factory=HardwareInfo)
    disks: list[DiskInfo] = Field(default_factory=list, max_length=64)
    adapters: list[AdapterInfo] = Field(default_factory=list, max_length=64)
    users: list[UserSession] = Field(default_factory=list, max_length=32)
    security: SecurityInfo = Field(default_factory=SecurityInfo)
    software: list[SoftwareInfo] = Field(default_factory=list, max_length=800)
