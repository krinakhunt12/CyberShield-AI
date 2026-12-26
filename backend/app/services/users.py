"""User administration with privilege-escalation and tenant-isolation rules."""
import uuid

from sqlalchemy.orm import Session as DbSession

from app.core import security
from app.core.config import Settings
from app.core.errors import bad_request, conflict, forbidden, not_found
from app.models import ROLE_RANK, RoleName, User, UserStatus
from app.repositories import users as repo
from app.services import auth as auth_service
from app.services.audit import record_audit


def _scope(actor: User) -> uuid.UUID | None:
    """None = unrestricted (super admin only)."""
    return None if actor.role_name == RoleName.super_admin.value else actor.organization_id


def assert_can_assign(actor: User, role: str) -> None:
    if actor.role_name == RoleName.super_admin.value:
        return
    if ROLE_RANK.get(role, 99) >= actor.rank:  # admins may only create roles strictly below their own
        raise forbidden("You cannot assign that role.")


def assert_can_manage(actor: User, target: User) -> None:
    if actor.role_name == RoleName.super_admin.value:
        return
    if target.rank >= actor.rank:
        raise forbidden("You cannot manage this user.")


def get_user_or_404(db: DbSession, actor: User, user_id: uuid.UUID) -> User:
    user = repo.get_user(db, user_id, _scope(actor))  # cross-tenant ids look like "not found" (no IDOR leak)
    if user is None:
        raise not_found("User not found.")
    return user


def _set_role(db: DbSession, user: User, role_name: str) -> None:
    role = repo.get_role(db, role_name)
    if role is None:
        raise bad_request("Unknown role.")
    user.roles = [role]


def create_user(db: DbSession, settings: Settings, actor: User, *, email: str, full_name: str, password: str, role: str, organization_id: uuid.UUID | None, ip: str) -> User:
    assert_can_assign(actor, role)
    org_id = actor.organization_id
    if organization_id and organization_id != actor.organization_id:
        if actor.role_name != RoleName.super_admin.value:
            raise forbidden("You cannot create users in another organization.")
        org = repo.get_org(db, organization_id)
        if org is None:
            raise not_found("Organization not found.")
        org_id = org.id
    errors = security.password_policy_errors(password, settings, email)
    if errors:
        raise bad_request(" ".join(errors), code="weak_password")
    if repo.get_user_by_email(db, email):
        raise conflict("A user with this email already exists.")
    user = User(organization_id=org_id, email=email, full_name=full_name, password_hash=security.hash_password(password), status=UserStatus.active.value)
    db.add(user)
    _set_role(db, user, role)
    db.flush()
    record_audit(db, action="user.created", organization_id=org_id, actor_user_id=actor.id, entity_type="user", entity_id=str(user.id), details={"email": email, "role": role}, ip=ip)
    db.commit()
    db.refresh(user)
    return user


def approve(db: DbSession, actor: User, user_id: uuid.UUID, role: str, ip: str) -> User:
    user = get_user_or_404(db, actor, user_id)
    if user.status != UserStatus.pending.value:
        raise conflict("Only pending users can be approved.")
    assert_can_assign(actor, role)
    user.status = UserStatus.active.value
    _set_role(db, user, role)
    record_audit(db, action="user.approved", organization_id=user.organization_id, actor_user_id=actor.id, entity_type="user", entity_id=str(user.id), details={"role": role}, ip=ip)
    db.commit()
    return user


def reject(db: DbSession, actor: User, user_id: uuid.UUID, ip: str) -> User:
    user = get_user_or_404(db, actor, user_id)
    if user.status != UserStatus.pending.value:
        raise conflict("Only pending users can be rejected.")
    user.status = UserStatus.rejected.value
    record_audit(db, action="user.rejected", organization_id=user.organization_id, actor_user_id=actor.id, entity_type="user", entity_id=str(user.id), ip=ip)
    db.commit()
    return user


def set_active(db: DbSession, actor: User, user_id: uuid.UUID, active: bool, ip: str) -> User:
    user = get_user_or_404(db, actor, user_id)
    if user.id == actor.id:
        raise bad_request("You cannot change your own activation status.")
    assert_can_manage(actor, user)
    if user.status == UserStatus.pending.value:
        raise conflict("Approve or reject pending users instead.")
    user.status = UserStatus.active.value if active else UserStatus.inactive.value
    if not active:
        auth_service.revoke_all_user_sessions(db, user.id)
    record_audit(db, action="user.activated" if active else "user.deactivated", organization_id=user.organization_id, actor_user_id=actor.id, entity_type="user", entity_id=str(user.id), ip=ip)
    db.commit()
    return user
