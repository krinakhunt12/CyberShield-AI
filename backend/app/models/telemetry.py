"""Devices, enrolment, telemetry, USB, alerts."""
import enum
import uuid
from datetime import datetime

from sqlalchemy import JSON, BigInteger, Boolean, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.security import utcnow
from app.database.session import Base, UTCDateTime


class DeviceStatus(str, enum.Enum):
    active = "active"
    revoked = "revoked"


class Severity(str, enum.Enum):
    low = "low"
    medium = "medium"
    high = "high"
    critical = "critical"


class AlertStatus(str, enum.Enum):
    new = "new"
    acknowledged = "acknowledged"
    investigating = "investigating"
    resolved = "resolved"
    false_positive = "false_positive"


OPEN_ALERT_STATUSES = (AlertStatus.new.value, AlertStatus.acknowledged.value, AlertStatus.investigating.value)


def _pk() -> Mapped[uuid.UUID]:
    return mapped_column(Uuid, primary_key=True, default=uuid.uuid4)


def _org() -> Mapped[uuid.UUID]:
    return mapped_column(Uuid, ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)


class EnrollmentToken(Base):
    """One-time, expiring token an admin creates so an agent can register itself."""

    __tablename__ = "enrollment_tokens"
    id: Mapped[uuid.UUID] = _pk()
    organization_id: Mapped[uuid.UUID] = _org()
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    label: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)


class Device(Base):
    __tablename__ = "devices"
    __table_args__ = (UniqueConstraint("organization_id", "device_uid", name="uq_device_uid_org"),)
    id: Mapped[uuid.UUID] = _pk()
    organization_id: Mapped[uuid.UUID] = _org()
    device_uid: Mapped[str] = mapped_column(String(64), nullable=False)  # agent-generated identity
    hostname: Mapped[str] = mapped_column(String(120), nullable=False)
    os_info: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    agent_version: Mapped[str] = mapped_column(String(32), default="", nullable=False)
    ip_address: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    status: Mapped[str] = mapped_column(String(16), default=DeviceStatus.active.value, nullable=False)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)  # labelled demo device
    device_group: Mapped[str] = mapped_column(String(60), default="", nullable=False)
    registered_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)
    last_heartbeat_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)


class DeviceCredential(Base):
    __tablename__ = "device_credentials"
    id: Mapped[uuid.UUID] = _pk()
    device_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("devices.id", ondelete="CASCADE"), unique=True, nullable=False)
    secret_hash: Mapped[str] = mapped_column(String(64), nullable=False)  # SHA-256 of a 256-bit random secret
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)


class DeviceInventory(Base):
    """Latest hardware/OS/software inventory per device (replaced on each report)."""

    __tablename__ = "device_inventory"
    device_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("devices.id", ondelete="CASCADE"), primary_key=True)
    organization_id: Mapped[uuid.UUID] = _org()
    collected_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)
    data: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)


class TelemetryBatch(Base):
    """Idempotency record: a retried batch is acknowledged but not stored twice."""

    __tablename__ = "telemetry_batches"
    __table_args__ = (UniqueConstraint("device_id", "batch_id", name="uq_batch_device"),)
    id: Mapped[uuid.UUID] = _pk()
    device_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("devices.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_id: Mapped[str] = mapped_column(String(64), nullable=False)
    received_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False, index=True)


class DeviceMetric(Base):
    __tablename__ = "device_metrics"
    __table_args__ = (Index("ix_metrics_device_ts", "device_id", "ts"),)
    id: Mapped[uuid.UUID] = _pk()
    organization_id: Mapped[uuid.UUID] = _org()
    device_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("devices.id", ondelete="CASCADE"), nullable=False)
    ts: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)
    cpu_percent: Mapped[float] = mapped_column(Float, nullable=False)
    ram_percent: Mapped[float] = mapped_column(Float, nullable=False)
    disk_percent: Mapped[float] = mapped_column(Float, nullable=False)
    net_bytes_sent: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    net_bytes_recv: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)


class ProcessLog(Base):
    __tablename__ = "process_logs"
    __table_args__ = (Index("ix_proc_device_ts", "device_id", "ts"),)
    id: Mapped[uuid.UUID] = _pk()
    organization_id: Mapped[uuid.UUID] = _org()
    device_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("devices.id", ondelete="CASCADE"), nullable=False)
    ts: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)
    pid: Mapped[int] = mapped_column(Integer, nullable=False)
    ppid: Mapped[int | None] = mapped_column(Integer, nullable=True)
    name: Mapped[str] = mapped_column(String(260), nullable=False)
    exe_path: Mapped[str | None] = mapped_column(String(520), nullable=True)
    cpu_percent: Mapped[float] = mapped_column(Float, default=0, nullable=False)
    memory_percent: Mapped[float] = mapped_column(Float, default=0, nullable=False)
    started_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)


class NetworkFlow(Base):
    """Connection metadata (no payloads). NOT flow-level ML features; see ML plan."""

    __tablename__ = "network_flows"
    __table_args__ = (Index("ix_net_device_ts", "device_id", "ts"),)
    id: Mapped[uuid.UUID] = _pk()
    organization_id: Mapped[uuid.UUID] = _org()
    device_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("devices.id", ondelete="CASCADE"), nullable=False)
    ts: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)
    pid: Mapped[int | None] = mapped_column(Integer, nullable=True)
    process_name: Mapped[str | None] = mapped_column(String(260), nullable=True)
    proto: Mapped[str] = mapped_column(String(4), nullable=False)
    local_addr: Mapped[str] = mapped_column(String(64), nullable=False)
    local_port: Mapped[int] = mapped_column(Integer, nullable=False)
    remote_addr: Mapped[str | None] = mapped_column(String(64), nullable=True)
    remote_port: Mapped[int | None] = mapped_column(Integer, nullable=True)
    state: Mapped[str] = mapped_column(String(24), default="", nullable=False)


class UsbDevice(Base):
    __tablename__ = "usb_devices"
    __table_args__ = (UniqueConstraint("organization_id", "vendor_id", "product_id", "serial", name="uq_usb_identity"),)
    id: Mapped[uuid.UUID] = _pk()
    organization_id: Mapped[uuid.UUID] = _org()
    vendor_id: Mapped[str] = mapped_column(String(8), nullable=False)
    product_id: Mapped[str] = mapped_column(String(8), nullable=False)
    serial: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    name: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    status: Mapped[str] = mapped_column(String(12), default="unapproved", nullable=False)  # unapproved|approved|blocked
    first_seen_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)
    decided_by: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    decided_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)


class UsbEvent(Base):
    __tablename__ = "usb_events"
    __table_args__ = (Index("ix_usbev_device_ts", "device_id", "ts"),)
    id: Mapped[uuid.UUID] = _pk()
    organization_id: Mapped[uuid.UUID] = _org()
    device_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("devices.id", ondelete="CASCADE"), nullable=False)
    usb_device_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("usb_devices.id", ondelete="CASCADE"), nullable=False)
    event: Mapped[str] = mapped_column(String(14), nullable=False)  # connected|disconnected
    ts: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)


class Alert(Base):
    __tablename__ = "alerts"
    __table_args__ = (
        Index("ix_alerts_org_status", "organization_id", "status", "created_at"),
        Index("ix_alerts_dedupe", "organization_id", "dedupe_key", "created_at"),
    )
    id: Mapped[uuid.UUID] = _pk()
    organization_id: Mapped[uuid.UUID] = _org()
    device_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("devices.id", ondelete="CASCADE"), nullable=True, index=True)
    category: Mapped[str] = mapped_column(String(40), nullable=False)  # usb|process|network|resource
    source: Mapped[str] = mapped_column(String(20), default="rule", nullable=False)  # rule|ml (ml in Phase 2+)
    rule_id: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    severity: Mapped[str] = mapped_column(String(10), nullable=False)
    score: Mapped[float | None] = mapped_column(Float, nullable=True)  # model score; null for rules
    evidence: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    recommendations: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    mitre: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    status: Mapped[str] = mapped_column(String(16), default=AlertStatus.new.value, nullable=False)
    assigned_to: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    dedupe_key: Mapped[str] = mapped_column(String(200), nullable=False)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow, nullable=False)


class AlertNote(Base):
    """Investigation notes and status changes (the incident timeline)."""

    __tablename__ = "alert_notes"
    id: Mapped[uuid.UUID] = _pk()
    organization_id: Mapped[uuid.UUID] = _org()
    alert_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("alerts.id", ondelete="CASCADE"), nullable=False, index=True)
    author_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    kind: Mapped[str] = mapped_column(String(10), default="note", nullable=False)  # note|status|assign
    body: Mapped[str] = mapped_column(String(2000), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)
