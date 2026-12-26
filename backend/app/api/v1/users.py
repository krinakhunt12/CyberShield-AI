import uuid

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session as DbSession

from app.api.deps import current_user, require_permission
from app.core.rate_limit import client_ip
from app.database.session import get_db
from app.core.config import Settings, get_settings
from app.core.errors import forbidden
from app.models import RoleName, User
from app.repositories import users as repo
from app.schemas.common import Page, PageParams
from app.schemas.user import UserApprove, UserCreate, UserOut
from app.services import users as svc

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return UserOut.from_user(user)


@router.get("", response_model=Page[UserOut])
def list_users(
    status: str | None = Query(None, pattern="^(pending|active|inactive|rejected)$"),
    role: str | None = Query(None, pattern="^(super_admin|security_admin|employee)$"),
    q: str | None = Query(None, max_length=100),
    page: int = 1, page_size: int = 25,
    actor: User = Depends(require_permission("users:read")),
    db: DbSession = Depends(get_db),
):
    p = PageParams(page, page_size)
    org_scope = None if actor.role_name == RoleName.super_admin.value else actor.organization_id
    rows, total = repo.list_users(db, org_id=org_scope, status=status, role=role, q=q, offset=p.offset, limit=p.page_size)
    return Page(items=[UserOut.from_user(u) for u in rows], total=total, page=p.page, page_size=p.page_size)


@router.post("", response_model=UserOut, status_code=201)
def create_user(body: UserCreate, request: Request, actor: User = Depends(require_permission("users:manage")), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    user = svc.create_user(db, settings, actor, email=body.email, full_name=body.full_name, password=body.password, role=body.role, organization_id=body.organization_id, ip=client_ip(request))
    return UserOut.from_user(user)


@router.post("/{user_id}/approve", response_model=UserOut)
def approve(user_id: uuid.UUID, body: UserApprove, request: Request, actor: User = Depends(require_permission("users:manage")), db: DbSession = Depends(get_db)):
    return UserOut.from_user(svc.approve(db, actor, user_id, body.role, client_ip(request)))


@router.post("/{user_id}/reject", response_model=UserOut)
def reject(user_id: uuid.UUID, request: Request, actor: User = Depends(require_permission("users:manage")), db: DbSession = Depends(get_db)):
    return UserOut.from_user(svc.reject(db, actor, user_id, client_ip(request)))


@router.post("/{user_id}/activate", response_model=UserOut)
def activate(user_id: uuid.UUID, request: Request, actor: User = Depends(require_permission("users:manage")), db: DbSession = Depends(get_db)):
    return UserOut.from_user(svc.set_active(db, actor, user_id, True, client_ip(request)))


@router.post("/{user_id}/deactivate", response_model=UserOut)
def deactivate(user_id: uuid.UUID, request: Request, actor: User = Depends(require_permission("users:manage")), db: DbSession = Depends(get_db)):
    return UserOut.from_user(svc.set_active(db, actor, user_id, False, client_ip(request)))
