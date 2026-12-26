from collections import Counter, defaultdict
from datetime import timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.api.deps import org_scope, require_permission
from app.core import security
from app.core.config import Settings, get_settings
from app.database.session import get_db
from app.models import Alert, Device, DeviceStatus, OPEN_ALERT_STATUSES, User
from app.risk_engine.scoring import risk_level
from app.schemas.agent import AlertOut
from app.services import devices as device_service
from app.services import domains as domain_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary")
def summary(actor: User = Depends(require_permission("alerts:read")), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    scope = org_scope(actor)
    dq, aq = select(Device), select(Alert)
    if scope is not None:
        dq, aq = dq.where(Device.organization_id == scope), aq.where(Alert.organization_id == scope)
    devices = list(db.scalars(dq.where(Device.status == DeviceStatus.active.value)))
    alerts = list(db.scalars(aq.where(Alert.created_at >= security.utcnow() - timedelta(days=14))))
    devs = device_service.summarize_devices(db, settings, devices)

    now = security.utcnow().replace(minute=0, second=0, microsecond=0)
    buckets: dict[str, Counter] = defaultdict(Counter)
    for a in alerts:
        if a.created_at >= now - timedelta(hours=23):
            buckets[a.created_at.replace(minute=0, second=0, microsecond=0).isoformat()][a.severity] += 1
    by_hour = []
    for i in range(24):
        h = (now - timedelta(hours=23 - i)).isoformat()
        c = buckets.get(h, Counter())
        by_hour.append({"hour": h, **{s: c.get(s, 0) for s in ("low", "medium", "high", "critical")}})

    open_alerts = [a for a in alerts if a.status in OPEN_ALERT_STATUSES]
    status_counts = Counter(a.status for a in alerts)
    top = sorted(devs, key=lambda d: d.risk_score, reverse=True)[:5]
    max_risk = max((d.risk_score for d in devs), default=0)
    recent = sorted(alerts, key=lambda a: a.created_at, reverse=True)[:8]
    names = {d.id: d.hostname for d in devices}
    return {
        "devices": {"total": len(devs), "online": sum(d.online for d in devs), "offline": sum(not d.online for d in devs)},
        "alerts": {
            "open": len(open_alerts), "critical_open": sum(a.severity == "critical" for a in open_alerts),
            "resolved": status_counts.get("resolved", 0) + status_counts.get("false_positive", 0),
            "by_status": {s: status_counts.get(s, 0) for s in ("new", "acknowledged", "investigating", "resolved", "false_positive")},
            "by_category": dict(Counter(a.category for a in alerts)),
            "by_severity_open": dict(Counter(a.severity for a in open_alerts)),
        },
        "alerts_by_hour": by_hour,
        "highest_device_risk": {"score": max_risk, "level": risk_level(max_risk)},
        "top_risk_devices": [d.model_dump(mode="json") for d in top],
        "recent_alerts": [AlertOut.model_validate(a).model_copy(update={"device_hostname": names.get(a.device_id)}).model_dump(mode="json") for a in recent],
    }


@router.get("/domains")
def domains(hours: int = Query(24, ge=1, le=168), actor: User = Depends(require_permission("devices:read")), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    return domain_service.domain_report(db, org_scope(actor), hours, settings.domain_lookup)
