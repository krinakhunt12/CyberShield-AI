"""Authentication use-cases: login, refresh rotation, logout, password flows, registration requests."""
import uuid
from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session as DbSession

from app.core import security
from app.core.config import Settings
from app.core.errors import AppError, bad_request, unauthorized
from app.models import PasswordResetToken, Session, User, UserStatus
from app.repositories import users as repo
from app.services import email as mail
from app.services.audit import record_audit, record_auth_event

GENERIC_LOGIN_ERROR = "Invalid email or password."


@dataclass
class IssuedSession:
    user: User
    access_token: str
    expires_in: int
    refresh_token: str


@dataclass
class ClientInfo:
    ip: str = ""
    user_agent: str = ""


def _issue_session(db: DbSession, settings: Settings, user: User, client: ClientInfo, family_id: uuid.UUID | None = None) -> IssuedSession:
    refresh = security.new_opaque_token()
    sess = Session(
        user_id=user.id, family_id=family_id or uuid.uuid4(), refresh_token_hash=security.hash_token(refresh),
        user_agent=client.user_agent[:255], ip=client.ip[:64],
        expires_at=security.utcnow() + timedelta(days=settings.refresh_token_days),
    )
    db.add(sess)
    db.flush()
    access, ttl = security.create_access_token(
        settings, user_id=user.id, org_id=user.organization_id, session_id=sess.id, role=user.role_name
    )
    return IssuedSession(user, access, ttl, refresh)


def revoke_family(db: DbSession, family_id: uuid.UUID) -> None:
    db.execute(update(Session).where(Session.family_id == family_id, Session.revoked_at.is_(None)).values(revoked_at=security.utcnow()))


def revoke_all_user_sessions(db: DbSession, user_id: uuid.UUID) -> None:
    db.execute(update(Session).where(Session.user_id == user_id, Session.revoked_at.is_(None)).values(revoked_at=security.utcnow()))


# ------------------------------------------------------------------ login
def login(db: DbSession, settings: Settings, email: str, password: str, client: ClientInfo) -> IssuedSession:
    now = security.utcnow()
    user = repo.get_user_by_email(db, email)
    # Always run exactly one Argon2 verification (dummy hash when the user is unknown).
    password_ok = security.verify_password(password, user.password_hash if user else None)

    def fail(reason: str) -> AppError:
        record_auth_event(db, event_type="login", success=False, email=email, reason=reason, user=user, ip=client.ip, user_agent=client.user_agent)
        db.commit()
        return unauthorized(GENERIC_LOGIN_ERROR)

    if user is None:
        raise fail("unknown_user")
    if user.locked_until and user.locked_until > now:
        raise fail("account_locked")  # no password check result is revealed while locked
    if not password_ok:
        user.failed_login_count += 1
        if user.failed_login_count >= settings.max_failed_logins:
            user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
            user.failed_login_count = 0
            record_audit(db, action="auth.account_locked", organization_id=user.organization_id, entity_type="user", entity_id=str(user.id), ip=client.ip)
        raise fail("bad_password")
    if user.status != UserStatus.active.value:
        raise fail(f"status_{user.status}")
    if not user.organization.is_active:
        raise fail("organization_inactive")

    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now
    if security.needs_rehash(user.password_hash):
        user.password_hash = security.hash_password(password)
    issued = _issue_session(db, settings, user, client)
    record_auth_event(db, event_type="login", success=True, email=email, user=user, ip=client.ip, user_agent=client.user_agent)
    db.commit()
    return issued


# ---------------------------------------------------------------- refresh
def refresh(db: DbSession, settings: Settings, refresh_token: str | None, client: ClientInfo) -> IssuedSession:
    if not refresh_token:
        raise unauthorized("Session expired.")
    now = security.utcnow()
    sess = db.scalar(select(Session).where(Session.refresh_token_hash == security.hash_token(refresh_token)))
    if sess is None:
        raise unauthorized("Session expired.")
    if sess.rotated_at is not None:
        # A rotated token was replayed: assume theft, kill the whole family.
        revoke_family(db, sess.family_id)
        user = db.get(User, sess.user_id)
        record_auth_event(db, event_type="refresh_reuse_detected", success=False, user=user, ip=client.ip, user_agent=client.user_agent, reason="token_reuse")
        record_audit(db, action="auth.refresh_reuse_detected", organization_id=user.organization_id if user else None, actor_user_id=sess.user_id, entity_type="session", entity_id=str(sess.id), ip=client.ip)
        db.commit()
        raise unauthorized("Session expired.")
    if sess.revoked_at is not None or sess.expires_at <= now:
        raise unauthorized("Session expired.")
    user = db.get(User, sess.user_id)
    if user is None or user.status != UserStatus.active.value or not user.organization.is_active:
        revoke_family(db, sess.family_id)
        db.commit()
        raise unauthorized("Session expired.")
    sess.rotated_at = now
    sess.revoked_at = now
    issued = _issue_session(db, settings, user, client, family_id=sess.family_id)
    db.commit()
    return issued


# ----------------------------------------------------------------- logout
def logout(db: DbSession, refresh_token: str | None, client: ClientInfo) -> None:
    if not refresh_token:
        return
    sess = db.scalar(select(Session).where(Session.refresh_token_hash == security.hash_token(refresh_token)))
    if sess is None:
        return
    revoke_family(db, sess.family_id)
    user = db.get(User, sess.user_id)
    record_auth_event(db, event_type="logout", success=True, user=user, ip=client.ip, user_agent=client.user_agent)
    db.commit()


def logout_all(db: DbSession, user: User, client: ClientInfo) -> None:
    revoke_all_user_sessions(db, user.id)
    record_auth_event(db, event_type="logout_all", success=True, user=user, ip=client.ip, user_agent=client.user_agent)
    db.commit()


# ---------------------------------------------------------- registration
def register_request(db: DbSession, settings: Settings, *, email: str, full_name: str, password: str, org_code: str, client: ClientInfo) -> None:
    """Creates a *pending* account. Outcome is never revealed to the caller (anti-enumeration)."""
    errors = security.password_policy_errors(password, settings, email)
    if errors:
        raise bad_request(" ".join(errors), code="weak_password")
    password_hash = security.hash_password(password)  # always hash: uniform timing
    org = repo.get_org_by_code(db, org_code)
    if org is None or not org.is_active or repo.get_user_by_email(db, email) is not None:
        record_auth_event(db, event_type="register_request", success=False, email=email, reason="ignored", ip=client.ip, user_agent=client.user_agent)
        db.commit()
        return
    user = User(organization_id=org.id, email=email, full_name=full_name, password_hash=password_hash, status=UserStatus.pending.value)
    db.add(user)
    db.flush()
    record_audit(db, action="user.registration_requested", organization_id=org.id, entity_type="user", entity_id=str(user.id), details={"email": email}, ip=client.ip)
    record_auth_event(db, event_type="register_request", success=True, email=email, user=user, ip=client.ip, user_agent=client.user_agent)
    db.commit()


# --------------------------------------------------------- password reset
def forgot_password(db: DbSession, settings: Settings, email: str, client: ClientInfo) -> None:
    user = repo.get_user_by_email(db, email)
    record_auth_event(db, event_type="password_reset_requested", success=user is not None, email=email, user=user, ip=client.ip, user_agent=client.user_agent)
    if user is None or user.status != UserStatus.active.value:
        db.commit()
        return
    token = security.new_opaque_token()
    db.add(PasswordResetToken(user_id=user.id, token_hash=security.hash_token(token), expires_at=security.utcnow() + timedelta(minutes=settings.password_reset_minutes)))
    db.commit()
    mail.send_password_reset(settings, user.email, token)


def reset_password(db: DbSession, settings: Settings, token: str, new_password: str, client: ClientInfo) -> None:
    now = security.utcnow()
    row = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == security.hash_token(token)))
    if row is None or row.used_at is not None or row.expires_at <= now:
        raise bad_request("This reset link is invalid or has expired.", code="invalid_reset_token")
    user = db.get(User, row.user_id)
    if user is None or user.status != UserStatus.active.value:
        raise bad_request("This reset link is invalid or has expired.", code="invalid_reset_token")
    errors = security.password_policy_errors(new_password, settings, user.email)
    if errors:
        raise bad_request(" ".join(errors), code="weak_password")
    user.password_hash = security.hash_password(new_password)
    user.failed_login_count, user.locked_until = 0, None
    row.used_at = now
    revoke_all_user_sessions(db, user.id)
    record_auth_event(db, event_type="password_reset", success=True, user=user, ip=client.ip, user_agent=client.user_agent)
    record_audit(db, action="auth.password_reset", organization_id=user.organization_id, actor_user_id=user.id, entity_type="user", entity_id=str(user.id), ip=client.ip)
    db.commit()


def change_password(db: DbSession, settings: Settings, user: User, current: str, new: str, client: ClientInfo) -> None:
    if not security.verify_password(current, user.password_hash):
        record_auth_event(db, event_type="password_change", success=False, user=user, reason="bad_current_password", ip=client.ip, user_agent=client.user_agent)
        db.commit()
        raise bad_request("Current password is incorrect.", code="bad_current_password")
    errors = security.password_policy_errors(new, settings, user.email)
    if errors:
        raise bad_request(" ".join(errors), code="weak_password")
    user.password_hash = security.hash_password(new)
    revoke_all_user_sessions(db, user.id)  # force re-login everywhere
    record_auth_event(db, event_type="password_change", success=True, user=user, ip=client.ip, user_agent=client.user_agent)
    record_audit(db, action="auth.password_changed", organization_id=user.organization_id, actor_user_id=user.id, entity_type="user", entity_id=str(user.id), ip=client.ip)
    db.commit()
