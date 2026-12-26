"""Shared FastAPI dependencies: DB, authentication, permission checks, CSRF guard."""
from dataclasses import dataclass

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session as DbSession

from app.core import security
from app.core.config import Settings, get_settings
from app.core.errors import AppError, forbidden, unauthorized
from app.core.rate_limit import client_ip
from app.database.session import get_db
from app.models import Session, User, UserStatus
from app.services.auth import ClientInfo

_bearer = HTTPBearer(auto_error=False)
CSRF_HEADER_VALUE = "CyberShield-Web"


@dataclass
class Principal:
    user: User
    session_id: object


def client_info(request: Request) -> ClientInfo:
    return ClientInfo(ip=client_ip(request), user_agent=request.headers.get("user-agent", ""))


def resolve_access_token(db: DbSession, settings: Settings, token: str) -> Principal | None:
    claims = security.decode_access_token(settings, token)
    if claims is None:
        return None
    sess = db.get(Session, claims.session_id)
    # Server-side revocation check: logout / deactivation / password change take effect immediately.
    if sess is None or sess.revoked_at is not None or sess.user_id != claims.user_id:
        return None
    user = db.get(User, claims.user_id)
    if user is None or user.status != UserStatus.active.value or user.organization_id != claims.org_id:
        return None
    return Principal(user=user, session_id=sess.id)


def get_principal(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: DbSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Principal:
    if creds is None or creds.scheme.lower() != "bearer":
        raise unauthorized()
    principal = resolve_access_token(db, settings, creds.credentials)
    if principal is None:
        raise unauthorized("Invalid or expired token.")
    return principal


def get_device(request: Request, db: DbSession = Depends(get_db)):
    from app.services.devices import authenticate_device

    return authenticate_device(db, request.headers.get("authorization"))


def org_scope(user: User):
    """None = unrestricted (super admin); otherwise the caller's organization id."""
    return None if user.role_name == "super_admin" else user.organization_id


def current_user(p: Principal = Depends(get_principal)) -> User:
    return p.user


def require_permission(code: str):
    """Default-deny authorization on the server; the frontend only mirrors this for UX."""

    def dep(user: User = Depends(current_user)) -> User:
        if code not in user.permission_codes:
            raise forbidden()
        return user

    return dep


def csrf_guard(request: Request, settings: Settings = Depends(get_settings)) -> None:
    """For cookie-authenticated endpoints: custom header (not sendable cross-site without CORS preflight) + Origin check."""
    if request.headers.get("x-requested-with") != CSRF_HEADER_VALUE:
        raise AppError(403, "csrf_failed", "Missing or invalid request header.")
    origin = request.headers.get("origin")
    if origin and origin not in settings.cors_origins:
        raise AppError(403, "csrf_failed", "Cross-origin request rejected.")
