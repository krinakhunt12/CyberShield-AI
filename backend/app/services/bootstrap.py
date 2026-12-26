"""Idempotent seeding of roles/permissions and the optional first super admin."""
import logging
import re

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.core import security
from app.core.config import Settings
from app.models import Organization, Permission, Role, RoleName, User, UserStatus

log = logging.getLogger(__name__)

ALL_PERMISSIONS = [
    "users:read", "users:manage", "organizations:manage", "audit:read",
    "devices:read", "devices:manage", "devices:read_own",
    "alerts:read", "alerts:manage", "incidents:manage",
    "usb:approve", "usb:request", "policies:manage", "models:manage",
    "reports:generate", "assistant:use", "scans:phishing", "incidents:report",
]

ROLE_PERMISSIONS: dict[str, list[str]] = {
    RoleName.super_admin.value: ALL_PERMISSIONS,
    RoleName.security_admin.value: [
        "users:read", "users:manage", "audit:read", "devices:read", "devices:manage", "alerts:read",
        "alerts:manage", "incidents:manage", "usb:approve", "policies:manage", "reports:generate",
        "assistant:use", "scans:phishing",
    ],
    RoleName.employee.value: ["devices:read_own", "usb:request", "scans:phishing", "incidents:report"],
}
ROLE_DESCRIPTIONS = {
    "super_admin": "Platform-wide administration",
    "security_admin": "Organization security administration",
    "employee": "Standard employee",
}


def seed_roles(db: DbSession) -> None:
    perms = {p.code: p for p in db.scalars(select(Permission))}
    for code in ALL_PERMISSIONS:
        if code not in perms:
            perms[code] = Permission(code=code)
            db.add(perms[code])
    roles = {r.name: r for r in db.scalars(select(Role))}
    for name, codes in ROLE_PERMISSIONS.items():
        role = roles.get(name) or Role(name=name, description=ROLE_DESCRIPTIONS[name])
        role.permissions = [perms[c] for c in codes]
        db.add(role)
    db.commit()


def seed_first_admin(db: DbSession, settings: Settings) -> None:
    if not (settings.first_superadmin_email and settings.first_superadmin_password):
        return
    if db.scalar(select(User.id).limit(1)) is not None:
        return
    password = settings.first_superadmin_password.get_secret_value()
    errors = security.password_policy_errors(password, settings, settings.first_superadmin_email)
    if errors:
        log.error("FIRST_SUPERADMIN_PASSWORD rejected by password policy: %s", " ".join(errors))
        return
    code = re.sub(r"[^a-z0-9]+", "-", settings.first_organization_name.lower()).strip("-") or "default"
    org = Organization(name=settings.first_organization_name, code=code)
    db.add(org)
    db.flush()
    user = User(
        organization_id=org.id, email=settings.first_superadmin_email.lower(), full_name="Super Admin",
        password_hash=security.hash_password(password), status=UserStatus.active.value,
    )
    user.roles = [db.scalar(select(Role).where(Role.name == RoleName.super_admin.value))]
    db.add(user)
    db.commit()
    log.info("Created first super admin account")


def run_bootstrap(db: DbSession, settings: Settings) -> None:
    seed_roles(db)
    seed_first_admin(db, settings)
