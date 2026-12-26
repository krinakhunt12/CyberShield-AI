"""Device enrolment, registration and device authentication."""
import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from app.core import security
from app.core.config import Settings
from app.core.errors import AppError, conflict, not_found, unauthorized
from app.models import Alert, Device, DeviceCredential, DeviceMetric, DeviceStatus, EnrollmentToken, OPEN_ALERT_STATUSES
from app.risk_engine.scoring import risk_level, risk_score
from app.schemas.agent import DeviceOut, RegisterIn
from app.services.audit import record_audit
from app.services.realtime import hub


def create_enrollment(db: DbSession, actor, label: str, valid_minutes: int, ip: str) -> tuple[str, EnrollmentToken]:
    token = security.new_opaque_token()
    row = EnrollmentToken(
        organization_id=actor.organization_id, token_hash=security.hash_token(token), label=label,
        created_by=actor.id, expires_at=security.utcnow() + timedelta(minutes=valid_minutes),
    )
    db.add(row)
    record_audit(db, action="device.enrollment_created", organization_id=actor.organization_id, actor_user_id=actor.id,
                 entity_type="enrollment_token", entity_id=str(row.id), details={"label": label, "valid_minutes": valid_minutes}, ip=ip)
    db.commit()
    return token, row


def register_device(db: DbSession, settings: Settings, body: RegisterIn, ip: str) -> tuple[Device, str]:
    now = security.utcnow()
    row = db.scalar(select(EnrollmentToken).where(EnrollmentToken.token_hash == security.hash_token(body.enrollment_token)))
    if row is None or row.used_at is not None or row.expires_at <= now:
        raise AppError(401, "invalid_enrollment_token", "Enrollment token is invalid, expired or already used.")
    existing = db.scalar(select(Device).where(Device.organization_id == row.organization_id, Device.device_uid == body.device_uid))
    if existing is not None:
        raise conflict("This device is already registered. Revoke it in the dashboard before re-enrolling.")
    device = Device(
        organization_id=row.organization_id, device_uid=body.device_uid, hostname=body.hostname, os_info=body.os_info,
        agent_version=body.agent_version, ip_address=ip, is_synthetic=body.synthetic, last_heartbeat_at=now,
    )
    db.add(device)
    db.flush()
    secret = security.new_opaque_token()
    db.add(DeviceCredential(device_id=device.id, secret_hash=security.hash_token(secret)))
    row.used_at = now  # single use
    record_audit(db, action="device.registered", organization_id=row.organization_id, actor_user_id=row.created_by,
                 entity_type="device", entity_id=str(device.id), details={"hostname": body.hostname, "synthetic": body.synthetic}, ip=ip)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("Device registration conflict.")
    hub.publish(device.organization_id, {"type": "device.registered", "device_id": str(device.id)})
    return device, secret


def authenticate_device(db: DbSession, header: str | None) -> Device:
    """Authorization: Device <device_id>.<secret>"""
    if not header or not header.startswith("Device "):
        raise unauthorized("Device authentication required.")
    try:
        dev_id_s, secret = header[7:].split(".", 1)
        dev_id = uuid.UUID(dev_id_s)
    except ValueError:
        raise unauthorized("Device authentication required.")
    cred = db.scalar(select(DeviceCredential).where(DeviceCredential.device_id == dev_id))
    # Compare against a dummy when the device is unknown so timing does not reveal existence.
    expected = cred.secret_hash if cred else "0" * 64
    ok = security.constant_time_equals(security.hash_token(secret), expected) and cred is not None
    device = db.get(Device, dev_id) if ok else None
    if device is None or device.status != DeviceStatus.active.value:
        raise unauthorized("Device authentication failed.")
    return device


def is_online(device: Device, settings: Settings) -> bool:
    if device.status != DeviceStatus.active.value or device.last_heartbeat_at is None:
        return False
    return (security.utcnow() - device.last_heartbeat_at).total_seconds() <= settings.online_threshold_seconds


def summarize_devices(db: DbSession, settings: Settings, devices: list[Device]) -> list[DeviceOut]:
    if not devices:
        return []
    ids = [d.id for d in devices]
    sev: dict[uuid.UUID, list[str]] = {i: [] for i in ids}
    for dev_id, severity in db.execute(select(Alert.device_id, Alert.severity).where(Alert.device_id.in_(ids), Alert.status.in_(OPEN_ALERT_STATUSES))):
        sev[dev_id].append(severity)
    out = []
    for d in devices:
        latest = db.scalar(select(DeviceMetric).where(DeviceMetric.device_id == d.id).order_by(DeviceMetric.ts.desc()).limit(1))
        score = risk_score(sev[d.id])
        o = DeviceOut.model_validate(d)
        o.online = is_online(d, settings)
        o.risk_score, o.risk_level, o.open_alerts = score, risk_level(score), len(sev[d.id])
        if latest:
            o.cpu_percent, o.ram_percent, o.disk_percent = latest.cpu_percent, latest.ram_percent, latest.disk_percent
        out.append(o)
    return out


def revoke(db: DbSession, actor, device: Device, ip: str) -> None:
    device.status = DeviceStatus.revoked.value
    device.revoked_at = security.utcnow()
    record_audit(db, action="device.revoked", organization_id=device.organization_id, actor_user_id=actor.id, entity_type="device", entity_id=str(device.id), ip=ip)
    db.commit()
    hub.publish(device.organization_id, {"type": "device.updated", "device_id": str(device.id)})


def get_device_scoped(db: DbSession, org_id: uuid.UUID | None, device_id: uuid.UUID) -> Device:
    q = select(Device).where(Device.id == device_id)
    if org_id is not None:
        q = q.where(Device.organization_id == org_id)
    d = db.scalar(q)
    if d is None:
        raise not_found("Device not found.")
    return d
