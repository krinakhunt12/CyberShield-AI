"""Agent-facing and device/alert schemas with strict limits (telemetry is untrusted input)."""
import uuid
from datetime import datetime
from typing import Literal

from pydantic import Field, field_validator

from app.schemas.common import ORMModel, StrictModel

Port = Field(ge=0, le=65535)


class RegisterIn(StrictModel):
    enrollment_token: str = Field(min_length=20, max_length=200)
    device_uid: str = Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    hostname: str = Field(min_length=1, max_length=120)
    os_info: str = Field(default="", max_length=200)
    agent_version: str = Field(default="", max_length=32)
    synthetic: bool = False


class RegisterOut(StrictModel):
    device_id: uuid.UUID
    device_secret: str  # shown once
    heartbeat_interval_seconds: int
    telemetry_interval_seconds: int


class MetricIn(StrictModel):
    cpu_percent: float = Field(ge=0, le=100)
    ram_percent: float = Field(ge=0, le=100)
    disk_percent: float = Field(ge=0, le=100)
    net_bytes_sent: int = Field(default=0, ge=0)
    net_bytes_recv: int = Field(default=0, ge=0)


class ProcessIn(StrictModel):
    pid: int = Field(ge=0)
    ppid: int | None = Field(default=None, ge=0)
    name: str = Field(min_length=1, max_length=260)
    exe_path: str | None = Field(default=None, max_length=520)
    cpu_percent: float = Field(default=0, ge=0, le=10000)
    memory_percent: float = Field(default=0, ge=0, le=100)
    started_at: datetime | None = None


class ConnectionIn(StrictModel):
    pid: int | None = Field(default=None, ge=0)
    process_name: str | None = Field(default=None, max_length=260)
    proto: Literal["tcp", "udp"]
    local_addr: str = Field(max_length=64)
    local_port: int = Port
    remote_addr: str | None = Field(default=None, max_length=64)
    remote_port: int | None = Field(default=None, ge=0, le=65535)
    state: str = Field(default="", max_length=24)


class UsbEventIn(StrictModel):
    event: Literal["connected", "disconnected"]
    vendor_id: str = Field(min_length=4, max_length=8, pattern=r"^[0-9A-Fa-f]+$")
    product_id: str = Field(min_length=4, max_length=8, pattern=r"^[0-9A-Fa-f]+$")
    serial: str = Field(default="", max_length=80)
    name: str = Field(default="", max_length=200)
    timestamp: datetime


class TelemetryBatchIn(StrictModel):
    batch_id: str = Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    collected_at: datetime
    metrics: MetricIn | None = None
    processes: list[ProcessIn] = Field(default_factory=list, max_length=500)
    connections: list[ConnectionIn] = Field(default_factory=list, max_length=1000)
    usb_events: list[UsbEventIn] = Field(default_factory=list, max_length=50)
    ip_address: str | None = Field(default=None, max_length=64)

    @field_validator("collected_at")
    @classmethod
    def _tz(cls, v: datetime) -> datetime:
        if v.tzinfo is None:
            raise ValueError("timestamp must include a timezone")
        return v


class TelemetryAck(StrictModel):
    accepted: bool
    duplicate: bool = False
    alerts_created: int = 0


# ------------------------------------------------------------- dashboard-facing
class DeviceOut(ORMModel):
    id: uuid.UUID
    hostname: str
    os_info: str
    agent_version: str
    ip_address: str
    status: str
    is_synthetic: bool
    device_group: str
    registered_at: datetime
    last_heartbeat_at: datetime | None
    online: bool = False
    risk_score: int = 0
    risk_level: str = "low"
    open_alerts: int = 0
    cpu_percent: float | None = None
    ram_percent: float | None = None
    disk_percent: float | None = None


class MetricOut(ORMModel):
    ts: datetime
    cpu_percent: float
    ram_percent: float
    disk_percent: float
    net_bytes_sent: int
    net_bytes_recv: int


class ProcessOut(ORMModel):
    pid: int
    ppid: int | None
    name: str
    exe_path: str | None
    cpu_percent: float
    memory_percent: float
    started_at: datetime | None


class ConnectionOut(ORMModel):
    ts: datetime
    pid: int | None
    process_name: str | None
    proto: str
    local_addr: str
    local_port: int
    remote_addr: str | None
    remote_port: int | None
    state: str


class UsbEventOut(StrictModel):
    ts: datetime
    event: str
    vendor_id: str
    product_id: str
    serial: str
    name: str
    usb_status: str


class AlertOut(ORMModel):
    id: uuid.UUID
    device_id: uuid.UUID | None
    device_hostname: str | None = None
    category: str
    source: str
    rule_id: str
    title: str
    description: str
    severity: str
    score: float | None
    evidence: dict
    recommendations: list
    mitre: list
    status: str
    assigned_to: uuid.UUID | None
    is_synthetic: bool
    created_at: datetime
    updated_at: datetime


class AlertNoteOut(ORMModel):
    id: uuid.UUID
    author_id: uuid.UUID | None
    author_name: str | None = None
    kind: str
    body: str
    created_at: datetime


class DeviceDetailOut(StrictModel):
    device: DeviceOut
    metrics: list[MetricOut]
    processes: list[ProcessOut]
    connections: list[ConnectionOut]
    usb_events: list[UsbEventOut]
    alerts: list[AlertOut]


class EnrollmentCreate(StrictModel):
    label: str = Field(default="", max_length=80)
    valid_minutes: int = Field(default=60, ge=5, le=1440)


class EnrollmentOut(StrictModel):
    token: str  # shown once
    expires_at: datetime
    label: str


class AlertStatusIn(StrictModel):
    status: Literal["acknowledged", "investigating", "resolved", "false_positive"]
    comment: str = Field(default="", max_length=1000)


class AlertAssignIn(StrictModel):
    user_id: uuid.UUID | None = None


class NoteIn(StrictModel):
    body: str = Field(min_length=1, max_length=2000)


class UsbDeviceOut(ORMModel):
    id: uuid.UUID
    vendor_id: str
    product_id: str
    serial: str
    name: str
    status: str
    first_seen_at: datetime
    decided_at: datetime | None


class UsbDecisionIn(StrictModel):
    status: Literal["approved", "blocked", "unapproved"]
