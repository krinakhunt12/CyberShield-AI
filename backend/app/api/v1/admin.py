"""Organizations (super admin) and audit logs (org-scoped)."""
import uuid

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from app.api.deps import require_permission
from app.core.errors import conflict
from app.core.rate_limit import client_ip
from app.database.session import get_db
from app.models import Organization, RoleName, User
from app.repositories import users as repo
from app.schemas.common import Page, PageParams
from app.schemas.user import AuditLogOut, OrganizationCreate, OrganizationOut
from app.services.audit import record_audit

router = APIRouter(tags=["admin"])


@router.get("/organizations", response_model=Page[OrganizationOut])
def list_organizations(page: int = 1, page_size: int = 25, actor: User = Depends(require_permission("organizations:manage")), db: DbSession = Depends(get_db)):
    p = PageParams(page, page_size)
    rows, total = repo.list_orgs(db, p.offset, p.page_size)
    return Page(items=[OrganizationOut.model_validate(o) for o in rows], total=total, page=p.page, page_size=p.page_size)


@router.post("/organizations", response_model=OrganizationOut, status_code=201)
def create_organization(body: OrganizationCreate, request: Request, actor: User = Depends(require_permission("organizations:manage")), db: DbSession = Depends(get_db)):
    org = Organization(name=body.name, code=body.code)
    db.add(org)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise conflict("An organization with that name or code already exists.")
    record_audit(db, action="organization.created", organization_id=org.id, actor_user_id=actor.id, entity_type="organization", entity_id=str(org.id), details={"name": body.name}, ip=client_ip(request))
    db.commit()
    return OrganizationOut.model_validate(org)


@router.get("/audit-logs", response_model=Page[AuditLogOut])
def list_audit_logs(
    action: str | None = Query(None, max_length=80),
    actor_id: uuid.UUID | None = None,
    organization_id: uuid.UUID | None = None,
    page: int = 1, page_size: int = 25,
    actor: User = Depends(require_permission("audit:read")),
    db: DbSession = Depends(get_db),
):
    p = PageParams(page, page_size)
    if actor.role_name == RoleName.super_admin.value:
        org_scope = organization_id  # optional filter
    else:
        org_scope = actor.organization_id  # forced tenant scope; query param ignored
    rows, total = repo.list_audit(db, org_id=org_scope, action=action, actor=actor_id, offset=p.offset, limit=p.page_size)
    return Page(items=[AuditLogOut.model_validate(r) for r in rows], total=total, page=p.page, page_size=p.page_size)
