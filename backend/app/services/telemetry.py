"""Telemetry ingestion: validate -> store -> detect -> alert. Idempotent per (device, batch_id)."""
from datetime import datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from app.core import security
from app.core.config import Settings
from app.detection import rules
from app.models import (
    Device, DeviceMetric, NetworkFlow, ProcessLog, TelemetryBatch, UsbDevice, UsbEvent,
)
from app.schemas.agent import TelemetryAck, TelemetryBatchIn
from app.services import alerts as alert_service
from app.services.realtime import hub


def _clamp(ts: datetime) -> datetime:
    now = security.utcnow()
    return ts if now - timedelta(days=7) <= ts <= now + timedelta(minutes=5) else now


def heartbeat(db: DbSession, device: Device, ip: str, agent_version: str | None = None) -> None:
    device.last_heartbeat_at = security.utcnow()
    device.ip_address = ip[:64]
    if agent_version:
        device.agent_version = agent_version[:32]
    db.commit()


def ingest(db: DbSession, settings: Settings, device: Device, b: TelemetryBatchIn, ip: str) -> TelemetryAck:
    db.add(TelemetryBatch(device_id=device.id, batch_id=b.batch_id))
    try:
        db.flush()
    except IntegrityError:  # retried batch: acknowledge without storing twice
        db.rollback()
        heartbeat(db, device, ip)
        return TelemetryAck(accepted=True, duplicate=True)

    ts = _clamp(b.collected_at)
    org = device.organization_id
    device.last_heartbeat_at = security.utcnow()
    device.ip_address = (b.ip_address or ip)[:64]

    candidates: list[rules.AlertCandidate] = []

    if b.metrics:
        m = b.metrics
        db.add(DeviceMetric(organization_id=org, device_id=device.id, ts=ts, cpu_percent=m.cpu_percent, ram_percent=m.ram_percent,
                            disk_percent=m.disk_percent, net_bytes_sent=m.net_bytes_sent, net_bytes_recv=m.net_bytes_recv))
        db.flush()
        recent = [r for (r,) in db.execute(select(DeviceMetric.cpu_percent).where(DeviceMetric.device_id == device.id).order_by(DeviceMetric.ts.desc()).limit(3))]
        c = rules.rule_sustained_cpu(list(reversed(recent)))
        if c:
            candidates.append(c)

    if b.processes:
        db.add_all(ProcessLog(organization_id=org, device_id=device.id, ts=ts, **p.model_dump()) for p in b.processes)
        candidates += rules.rules_process([p.model_dump() for p in b.processes])

    if b.connections:
        db.add_all(NetworkFlow(organization_id=org, device_id=device.id, ts=ts, **c.model_dump()) for c in b.connections)
        candidates += rules.rule_connection_fanout([c.model_dump() for c in b.connections])

    for ev in b.usb_events:
        vid, pid = ev.vendor_id.upper(), ev.product_id.upper()
        usb = db.scalar(select(UsbDevice).where(UsbDevice.organization_id == org, UsbDevice.vendor_id == vid,
                                                UsbDevice.product_id == pid, UsbDevice.serial == ev.serial))
        if usb is None:
            usb = UsbDevice(organization_id=org, vendor_id=vid, product_id=pid, serial=ev.serial, name=ev.name)
            db.add(usb)
            db.flush()
        db.add(UsbEvent(organization_id=org, device_id=device.id, usb_device_id=usb.id, event=ev.event, ts=_clamp(ev.timestamp)))
        if ev.event == "connected":
            c = rules.rule_usb(usb.status, vid, pid, ev.serial, usb.name or ev.name, device.hostname)
            if c:
                candidates.append(c)

    created = []
    for c in candidates:
        a = alert_service.create_if_new(db, device, c, settings.alert_dedupe_minutes)
        if a:
            created.append(a)
    db.commit()
    for a in created:
        alert_service.announce(a)
    hub.publish(org, {"type": "device.updated", "device_id": str(device.id)})
    return TelemetryAck(accepted=True, alerts_created=len(created))


def purge_old(db: DbSession, retention_days: int) -> int:
    """Retention: delete raw telemetry older than the configured window (alerts/audit are kept)."""
    cutoff = security.utcnow() - timedelta(days=retention_days)
    total = 0
    for model, col in ((DeviceMetric, DeviceMetric.ts), (ProcessLog, ProcessLog.ts), (NetworkFlow, NetworkFlow.ts), (TelemetryBatch, TelemetryBatch.received_at)):
        total += db.execute(delete(model).where(col < cutoff)).rowcount or 0
    db.commit()
    return total
