"""Threat intelligence aggregated from this installation's own alerts. No external feed."""
from collections import Counter
from datetime import timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.api.deps import org_scope, require_permission
from app.core import security
from app.database.session import get_db
from app.models import Alert, Device, OPEN_ALERT_STATUSES, User

router = APIRouter(prefix="/intelligence", tags=["intelligence"])
SEVERITIES = ("low", "medium", "high", "critical")

# Mirrors app/detection/rules.py (see documentation/DETECTION_RULES.md).
RULES = [
    {"id": "USB-001", "category": "usb", "name": "Unapproved or blocked USB storage", "mitre": ["T1091", "T1052.001"]},
    {"id": "PROC-001", "category": "process", "name": "Executable running from a user-writable location", "mitre": ["T1204.002", "T1036"]},
    {"id": "PROC-002", "category": "process", "name": "Credential dumping tool name", "mitre": ["T1003"]},
    {"id": "NET-001", "category": "network", "name": "Unusual connection fan-out", "mitre": ["T1046"]},
    {"id": "RES-001", "category": "resource", "name": "Sustained very high CPU usage", "mitre": ["T1496"]},
]


@router.get("/summary")
def summary(days: int = Query(30, ge=1, le=90), actor: User = Depends(require_permission("alerts:read")), db: DbSession = Depends(get_db)):
    now = security.utcnow()
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    start = today - timedelta(days=days - 1)
    stmt = select(Alert).where(Alert.created_at >= start - timedelta(days=days))
    scope = org_scope(actor)
    if scope is not None:
        stmt = stmt.where(Alert.organization_id == scope)
    rows = list(db.scalars(stmt))
    current = [a for a in rows if a.created_at >= start]
    # Same elapsed length as the current window, so a partial today is compared fairly.
    previous = [a for a in rows if start - timedelta(days=days) <= a.created_at < now - timedelta(days=days)]

    buckets = {(start + timedelta(days=i)).date().isoformat(): Counter() for i in range(days)}
    for a in current:
        day = a.created_at.date().isoformat()
        if day in buckets:
            buckets[day][a.severity] += 1
    open_by_device = Counter(a.device_id for a in current if a.device_id and a.status in OPEN_ALERT_STATUSES)
    names = dict(db.execute(select(Device.id, Device.hostname).where(Device.id.in_(list(open_by_device)))).all()) if open_by_device else {}
    rules = Counter(a.rule_id for a in current)
    techniques = Counter(t for a in current for t in a.mitre)
    return {
        "days": days,
        "total": len(current),
        "previous_total": len(previous),
        "open": sum(a.status in OPEN_ALERT_STATUSES for a in current),
        "daily": [{"date": d, **{s: c.get(s, 0) for s in SEVERITIES}} for d, c in buckets.items()],
        "by_category": dict(Counter(a.category for a in current)),
        "by_severity": dict(Counter(a.severity for a in current)),
        "by_status": dict(Counter(a.status for a in current)),
        "rules": [{**r, "count": rules.get(r["id"], 0)} for r in RULES],
        "techniques": [{"id": t, "count": n} for t, n in techniques.most_common()],
        "top_devices": [{"id": str(i), "hostname": names.get(i, "Unknown"), "open_alerts": n} for i, n in open_by_device.most_common(5)],
    }
