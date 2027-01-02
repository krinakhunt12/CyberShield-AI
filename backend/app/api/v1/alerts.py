import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session as DbSession

from app.api.deps import org_scope, require_permission
from app.core.errors import bad_request
from app.core.rate_limit import client_ip
from app.database.session import get_db
from app.models import Alert, AlertNote, Device, User
from app.repositories import users as users_repo
from app.schemas.agent import AlertAssignIn, AlertNoteOut, AlertOut, AlertStatusIn, NoteIn
from app.schemas.common import Page, PageParams
from app.services import alerts as svc

router = APIRouter(prefix="/alerts", tags=["alerts"])
SEV_ORDER = {"critical": 4, "high": 3, "medium": 2, "low": 1}


def _out(db: DbSession, a: Alert) -> AlertOut:
    host = db.scalar(select(Device.hostname).where(Device.id == a.device_id)) if a.device_id else None
    return AlertOut.model_validate(a).model_copy(update={"device_hostname": host})


@router.get("", response_model=Page[AlertOut])
def list_alerts(
    severity: str | None = Query(None, pattern="^(low|medium|high|critical)$"),
    status: str | None = Query(None, pattern="^(new|acknowledged|investigating|resolved|false_positive|open)$"),
    category: str | None = Query(None, max_length=40),
    device_id: uuid.UUID | None = None,
    q: str | None = Query(None, max_length=100),
    created_from: datetime | None = None,
    created_to: datetime | None = None,
    sort: str = Query("-created_at", pattern="^-?(created_at|severity)$"),
    page: int = 1, page_size: int = 25,
    actor: User = Depends(require_permission("alerts:read")), db: DbSession = Depends(get_db),
):
    p = PageParams(page, page_size)
    stmt = select(Alert)
    scope = org_scope(actor)
    if scope is not None:
        stmt = stmt.where(Alert.organization_id == scope)
    if severity:
        stmt = stmt.where(Alert.severity == severity)
    if status == "open":
        stmt = stmt.where(Alert.status.in_(("new", "acknowledged", "investigating")))
    elif status:
        stmt = stmt.where(Alert.status == status)
    if category:
        stmt = stmt.where(Alert.category == category)
    if device_id:
        stmt = stmt.where(Alert.device_id == device_id)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(Alert.title).like(like), func.lower(Alert.description).like(like)))
    # A timestamp without an offset is read as UTC.
    if created_from:
        stmt = stmt.where(Alert.created_at >= (created_from if created_from.tzinfo else created_from.replace(tzinfo=timezone.utc)))
    if created_to:
        stmt = stmt.where(Alert.created_at <= (created_to if created_to.tzinfo else created_to.replace(tzinfo=timezone.utc)))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    desc = sort.startswith("-")
    if sort.lstrip("-") == "severity":
        from sqlalchemy import case

        order = case(*[(Alert.severity == k, v) for k, v in SEV_ORDER.items()], else_=0)
        stmt = stmt.order_by(order.desc() if desc else order.asc(), Alert.created_at.desc())
    else:
        stmt = stmt.order_by(Alert.created_at.desc() if desc else Alert.created_at.asc())
    rows = db.scalars(stmt.offset(p.offset).limit(p.page_size)).all()
    return Page(items=[_out(db, a) for a in rows], total=total, page=p.page, page_size=p.page_size)


@router.get("/{alert_id}", response_model=AlertOut)
def get_alert(alert_id: uuid.UUID, actor: User = Depends(require_permission("alerts:read")), db: DbSession = Depends(get_db)):
    return _out(db, svc.get_scoped(db, org_scope(actor), alert_id))


@router.get("/{alert_id}/timeline", response_model=list[AlertNoteOut])
def timeline(alert_id: uuid.UUID, actor: User = Depends(require_permission("alerts:read")), db: DbSession = Depends(get_db)):
    a = svc.get_scoped(db, org_scope(actor), alert_id)
    rows = db.execute(select(AlertNote, User.full_name).outerjoin(User, User.id == AlertNote.author_id).where(AlertNote.alert_id == a.id).order_by(AlertNote.created_at)).all()
    return [AlertNoteOut.model_validate(n).model_copy(update={"author_name": name}) for n, name in rows]


@router.post("/{alert_id}/status", response_model=AlertOut)
def set_status(alert_id: uuid.UUID, body: AlertStatusIn, request: Request, actor: User = Depends(require_permission("alerts:manage")), db: DbSession = Depends(get_db)):
    a = svc.get_scoped(db, org_scope(actor), alert_id)
    return _out(db, svc.change_status(db, actor, a, body.status, body.comment, client_ip(request)))


@router.post("/{alert_id}/assign", response_model=AlertOut)
def assign(alert_id: uuid.UUID, body: AlertAssignIn, request: Request, actor: User = Depends(require_permission("alerts:manage")), db: DbSession = Depends(get_db)):
    a = svc.get_scoped(db, org_scope(actor), alert_id)
    assignee = None
    if body.user_id:
        assignee = users_repo.get_user(db, body.user_id, a.organization_id)  # assignee must belong to the alert's org
        if assignee is None or "alerts:manage" not in assignee.permission_codes:
            raise bad_request("Assignee must be an administrator in the same organization.")
    return _out(db, svc.assign(db, actor, a, assignee, client_ip(request)))


@router.post("/{alert_id}/notes", status_code=201)
def add_note(alert_id: uuid.UUID, body: NoteIn, actor: User = Depends(require_permission("alerts:manage")), db: DbSession = Depends(get_db)):
    a = svc.get_scoped(db, org_scope(actor), alert_id)
    svc.add_note(db, actor, a, body.body)
    return {"message": "Note added."}
