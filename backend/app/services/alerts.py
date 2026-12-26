"""Alert creation (with duplicate suppression) and the investigation workflow."""
import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.core import security
from app.core.errors import bad_request, not_found
from app.detection.rules import AlertCandidate
from app.models import Alert, AlertNote, AlertStatus, Device, OPEN_ALERT_STATUSES, User
from app.services.audit import record_audit
from app.services.realtime import hub

ALLOWED = {
    "new": {"acknowledged", "false_positive"},
    "acknowledged": {"investigating", "resolved", "false_positive"},
    "investigating": {"resolved", "false_positive"},
    "resolved": {"investigating"},
    "false_positive": {"investigating"},
}


def create_if_new(db: DbSession, device: Device, c: AlertCandidate, dedupe_minutes: int) -> Alert | None:
    """Duplicate suppression: skip when an open alert with the same key exists within the window."""
    since = security.utcnow() - timedelta(minutes=dedupe_minutes)
    key = f"{device.id}:{c.dedupe_key}"
    dup = db.scalar(select(Alert.id).where(Alert.organization_id == device.organization_id, Alert.dedupe_key == key,
                                           Alert.created_at >= since, Alert.status.in_(OPEN_ALERT_STATUSES)).limit(1))
    if dup:
        return None
    a = Alert(
        organization_id=device.organization_id, device_id=device.id, category=c.category, rule_id=c.rule_id, title=c.title,
        description=c.description, severity=c.severity, evidence=c.evidence, recommendations=c.recommendations, mitre=c.mitre,
        dedupe_key=key, is_synthetic=device.is_synthetic,
    )
    db.add(a)
    db.flush()
    return a


def announce(alert: Alert) -> None:
    hub.publish(alert.organization_id, {"type": "alert.created", "id": str(alert.id), "severity": alert.severity})


def get_scoped(db: DbSession, org_id: uuid.UUID | None, alert_id: uuid.UUID) -> Alert:
    q = select(Alert).where(Alert.id == alert_id)
    if org_id is not None:
        q = q.where(Alert.organization_id == org_id)
    a = db.scalar(q)
    if a is None:
        raise not_found("Alert not found.")
    return a


def _note(db: DbSession, alert: Alert, author: User, kind: str, body: str) -> None:
    db.add(AlertNote(organization_id=alert.organization_id, alert_id=alert.id, author_id=author.id, kind=kind, body=body))


def change_status(db: DbSession, actor: User, alert: Alert, new: str, comment: str, ip: str) -> Alert:
    if new not in ALLOWED.get(alert.status, set()):
        raise bad_request(f"Cannot move an alert from '{alert.status}' to '{new}'.", code="invalid_transition")
    old = alert.status
    alert.status = new
    if new == AlertStatus.acknowledged.value and alert.assigned_to is None:
        alert.assigned_to = actor.id
    _note(db, alert, actor, "status", f"{old} -> {new}" + (f": {comment}" if comment else ""))
    record_audit(db, action="alert.status_changed", organization_id=alert.organization_id, actor_user_id=actor.id,
                 entity_type="alert", entity_id=str(alert.id), details={"from": old, "to": new}, ip=ip)
    db.commit()
    hub.publish(alert.organization_id, {"type": "alert.updated", "id": str(alert.id)})
    return alert


def assign(db: DbSession, actor: User, alert: Alert, user: User | None, ip: str) -> Alert:
    alert.assigned_to = user.id if user else None
    _note(db, alert, actor, "assign", f"assigned to {user.full_name}" if user else "unassigned")
    record_audit(db, action="alert.assigned", organization_id=alert.organization_id, actor_user_id=actor.id,
                 entity_type="alert", entity_id=str(alert.id), details={"assignee": str(user.id) if user else None}, ip=ip)
    db.commit()
    hub.publish(alert.organization_id, {"type": "alert.updated", "id": str(alert.id)})
    return alert


def add_note(db: DbSession, actor: User, alert: Alert, body: str) -> None:
    _note(db, alert, actor, "note", body)
    db.commit()
