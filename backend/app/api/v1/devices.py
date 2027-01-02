import uuid

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from app.api.deps import org_scope, require_permission
from app.core.config import Settings, get_settings
from app.core.rate_limit import client_ip
from app.database.session import get_db
from app.models import Alert, Device, DeviceMetric, NetworkFlow, ProcessLog, UsbDevice, UsbEvent, User
from app.schemas.agent import (
    AlertOut, ConnectionOut, DeviceDetailOut, DeviceOut, EnrollmentCreate, EnrollmentOut, MetricOut, ProcessOut, UsbEventOut,
)
from app.schemas.common import Message, Page, PageParams
from app.services import devices as svc
from app.services import inventory as inventory_service

router = APIRouter(tags=["devices"])


@router.post("/devices/enrollment-tokens", response_model=EnrollmentOut, status_code=201)
def create_enrollment(body: EnrollmentCreate, request: Request, actor: User = Depends(require_permission("devices:manage")), db: DbSession = Depends(get_db)):
    token, row = svc.create_enrollment(db, actor, body.label, body.valid_minutes, client_ip(request))
    return EnrollmentOut(token=token, expires_at=row.expires_at, label=row.label)


@router.get("/devices", response_model=Page[DeviceOut])
def list_devices(
    q: str | None = Query(None, max_length=100), page: int = 1, page_size: int = 25,
    actor: User = Depends(require_permission("devices:read")), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings),
):
    p = PageParams(page, page_size)
    stmt = select(Device)
    scope = org_scope(actor)
    if scope is not None:
        stmt = stmt.where(Device.organization_id == scope)
    if q:
        stmt = stmt.where(func.lower(Device.hostname).like(f"%{q.lower()}%"))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(Device.registered_at.desc()).offset(p.offset).limit(p.page_size)).all()
    return Page(items=svc.summarize_devices(db, settings, list(rows)), total=total, page=p.page, page_size=p.page_size)


@router.get("/devices/{device_id}", response_model=DeviceDetailOut)
def device_detail(device_id: uuid.UUID, actor: User = Depends(require_permission("devices:read")), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    d = svc.get_device_scoped(db, org_scope(actor), device_id)
    metrics = db.scalars(select(DeviceMetric).where(DeviceMetric.device_id == d.id).order_by(DeviceMetric.ts.desc()).limit(120)).all()
    last_proc_ts = db.scalar(select(func.max(ProcessLog.ts)).where(ProcessLog.device_id == d.id))
    procs = db.scalars(select(ProcessLog).where(ProcessLog.device_id == d.id, ProcessLog.ts == last_proc_ts).order_by(ProcessLog.cpu_percent.desc()).limit(100)).all() if last_proc_ts else []
    last_net_ts = db.scalar(select(func.max(NetworkFlow.ts)).where(NetworkFlow.device_id == d.id))
    conns = db.scalars(select(NetworkFlow).where(NetworkFlow.device_id == d.id, NetworkFlow.ts == last_net_ts).limit(200)).all() if last_net_ts else []
    usb = db.execute(select(UsbEvent, UsbDevice).join(UsbDevice, UsbDevice.id == UsbEvent.usb_device_id).where(UsbEvent.device_id == d.id).order_by(UsbEvent.ts.desc()).limit(50)).all()
    alerts = db.scalars(select(Alert).where(Alert.device_id == d.id).order_by(Alert.created_at.desc()).limit(25)).all()
    summary = svc.summarize_devices(db, settings, [d])[0]
    return DeviceDetailOut(
        device=summary,
        metrics=[MetricOut.model_validate(m) for m in reversed(metrics)],
        processes=[ProcessOut.model_validate(p) for p in procs],
        connections=[ConnectionOut.model_validate(c) for c in conns],
        usb_events=[UsbEventOut(ts=e.ts, event=e.event, vendor_id=u.vendor_id, product_id=u.product_id, serial=u.serial, name=u.name, usb_status=u.status) for e, u in usb],
        alerts=[AlertOut.model_validate(a).model_copy(update={"device_hostname": d.hostname}) for a in alerts],
    )


@router.get("/devices/{device_id}/inventory")
def device_inventory(device_id: uuid.UUID, actor: User = Depends(require_permission("devices:read")), db: DbSession = Depends(get_db)):
    return inventory_service.report(db, svc.get_device_scoped(db, org_scope(actor), device_id))


@router.post("/devices/{device_id}/revoke", response_model=Message)
def revoke_device(device_id: uuid.UUID, request: Request, actor: User = Depends(require_permission("devices:manage")), db: DbSession = Depends(get_db)):
    d = svc.get_device_scoped(db, org_scope(actor), device_id)
    svc.revoke(db, actor, d, client_ip(request))
    return Message(message="Device revoked. Its credentials no longer work.")
