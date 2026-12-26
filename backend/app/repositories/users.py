"""Data access for tenants and users. Every tenant-owned lookup takes an org scope.

`org_id=None` means "no tenant restriction" and is passed ONLY for super admins by the service layer.
"""
import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session as DbSession

from app.models import AuditLog, Organization, Role, User, user_roles


def get_user_by_email(db: DbSession, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email.lower()))


def get_user(db: DbSession, user_id: uuid.UUID, org_id: uuid.UUID | None) -> User | None:
    q = select(User).where(User.id == user_id)
    if org_id is not None:
        q = q.where(User.organization_id == org_id)
    return db.scalar(q)


def list_users(
    db: DbSession, *, org_id: uuid.UUID | None, status: str | None, role: str | None, q: str | None,
    offset: int, limit: int,
) -> tuple[list[User], int]:
    stmt = select(User)
    if org_id is not None:
        stmt = stmt.where(User.organization_id == org_id)
    if status:
        stmt = stmt.where(User.status == status)
    if role:
        stmt = stmt.where(User.id.in_(select(user_roles.c.user_id).join(Role, Role.id == user_roles.c.role_id).where(Role.name == role)))
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(User.email).like(like), func.lower(User.full_name).like(like)))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(User.created_at.desc()).offset(offset).limit(limit)).unique().all()
    return list(rows), total


def get_role(db: DbSession, name: str) -> Role | None:
    return db.scalar(select(Role).where(Role.name == name))


def get_org(db: DbSession, org_id: uuid.UUID) -> Organization | None:
    return db.get(Organization, org_id)


def get_org_by_code(db: DbSession, code: str) -> Organization | None:
    return db.scalar(select(Organization).where(Organization.code == code.lower()))


def list_orgs(db: DbSession, offset: int, limit: int) -> tuple[list[Organization], int]:
    total = db.scalar(select(func.count()).select_from(Organization)) or 0
    rows = db.scalars(select(Organization).order_by(Organization.created_at).offset(offset).limit(limit)).all()
    return list(rows), total


def list_audit(
    db: DbSession, *, org_id: uuid.UUID | None, action: str | None, actor: uuid.UUID | None, offset: int, limit: int
) -> tuple[list[AuditLog], int]:
    stmt = select(AuditLog)
    if org_id is not None:
        stmt = stmt.where(AuditLog.organization_id == org_id)
    if action:
        stmt = stmt.where(AuditLog.action == action)
    if actor:
        stmt = stmt.where(AuditLog.actor_user_id == actor)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(AuditLog.created_at.desc()).offset(offset).limit(limit)).all()
    return list(rows), total
