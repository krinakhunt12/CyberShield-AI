import uuid

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from app.api.deps import org_scope, require_permission
from app.core import security
from app.core.errors import not_found
from app.core.rate_limit import client_ip
from app.database.session import get_db
from app.models import UsbDevice, User
from app.schemas.agent import UsbDecisionIn, UsbDeviceOut
from app.schemas.common import Page, PageParams
from app.services.audit import record_audit

router = APIRouter(prefix="/usb", tags=["usb"])


@router.get("/devices", response_model=Page[UsbDeviceOut])
def list_usb(
    status: str | None = Query(None, pattern="^(unapproved|approved|blocked)$"), page: int = 1, page_size: int = 25,
    actor: User = Depends(require_permission("devices:read")), db: DbSession = Depends(get_db),
):
    p = PageParams(page, page_size)
    stmt = select(UsbDevice)
    scope = org_scope(actor)
    if scope is not None:
        stmt = stmt.where(UsbDevice.organization_id == scope)
    if status:
        stmt = stmt.where(UsbDevice.status == status)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(UsbDevice.first_seen_at.desc()).offset(p.offset).limit(p.page_size)).all()
    return Page(items=[UsbDeviceOut.model_validate(r) for r in rows], total=total, page=p.page, page_size=p.page_size)


@router.post("/devices/{usb_id}/decision", response_model=UsbDeviceOut)
def decide(usb_id: uuid.UUID, body: UsbDecisionIn, request: Request, actor: User = Depends(require_permission("usb:approve")), db: DbSession = Depends(get_db)):
    """Monitoring policy only: records the allow/deny decision used by alert rules. It does not enforce OS-level blocking."""
    q = select(UsbDevice).where(UsbDevice.id == usb_id)
    scope = org_scope(actor)
    if scope is not None:
        q = q.where(UsbDevice.organization_id == scope)
    usb = db.scalar(q)
    if usb is None:
        raise not_found("USB device not found.")
    usb.status, usb.decided_by, usb.decided_at = body.status, actor.id, security.utcnow()
    record_audit(db, action="usb.decision", organization_id=usb.organization_id, actor_user_id=actor.id, entity_type="usb_device",
                 entity_id=str(usb.id), details={"status": body.status, "vendor_id": usb.vendor_id, "product_id": usb.product_id}, ip=client_ip(request))
    db.commit()
    return UsbDeviceOut.model_validate(usb)
