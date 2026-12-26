"""Cryptographic helpers: password hashing, JWTs, opaque tokens, password policy."""
import hashlib
import hmac
import re
import secrets
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from app.core.config import Settings

_hasher = PasswordHasher()  # Argon2id with library defaults (RFC 9106 low-memory profile)
# Verified against when the account does not exist, to flatten login timing.
_DUMMY_HASH = _hasher.hash("cybershield-dummy-password")

_COMMON_PASSWORDS = {
    "password", "password1", "password123", "123456789012", "qwertyuiop12", "letmein12345",
    "administrator", "welcome12345", "changeme1234", "iloveyou1234", "cybershield", "cybershield123",
}


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


# --------------------------------------------------------------- passwords
def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    """Constant-ish time: always performs one Argon2 verification."""
    try:
        _hasher.verify(password_hash or _DUMMY_HASH, password)
        return password_hash is not None
    except (VerifyMismatchError, InvalidHashError):
        return False


def needs_rehash(password_hash: str) -> bool:
    return _hasher.check_needs_rehash(password_hash)


def password_policy_errors(password: str, settings: Settings, email: str | None = None) -> list[str]:
    errors: list[str] = []
    if len(password) < settings.password_min_length:
        errors.append(f"Password must be at least {settings.password_min_length} characters long.")
    if len(password) > 128:
        errors.append("Password must be at most 128 characters long.")
    if password.lower() in _COMMON_PASSWORDS:
        errors.append("Password is too common.")
    if email:
        local = email.split("@")[0].lower()
        if len(local) >= 3 and local in password.lower():
            errors.append("Password must not contain your email name.")
    classes = sum(bool(re.search(p, password)) for p in (r"[a-z]", r"[A-Z]", r"\d", r"[^\w\s]"))
    if classes < 3:
        errors.append("Use at least three of: lowercase, uppercase, digits, symbols.")
    return errors


# ----------------------------------------------------------- opaque tokens
def new_opaque_token() -> str:
    return secrets.token_urlsafe(32)  # 256 bits


def hash_token(token: str) -> str:
    """SHA-256 is appropriate for high-entropy random tokens (not for passwords)."""
    return hashlib.sha256(token.encode()).hexdigest()


def constant_time_equals(a: str, b: str) -> bool:
    return hmac.compare_digest(a.encode(), b.encode())


# --------------------------------------------------------------------- JWT
@dataclass(frozen=True)
class AccessClaims:
    user_id: uuid.UUID
    org_id: uuid.UUID
    session_id: uuid.UUID
    role: str | None


def create_access_token(settings: Settings, *, user_id, org_id, session_id, role: str | None) -> tuple[str, int]:
    now = utcnow()
    expires = timedelta(minutes=settings.access_token_minutes)
    payload = {
        "sub": str(user_id),
        "org": str(org_id),
        "sid": str(session_id),
        "role": role,
        "jti": uuid.uuid4().hex,
        "iat": now,
        "exp": now + expires,
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
    }
    token = jwt.encode(payload, settings.secret_key.get_secret_value(), algorithm="HS256")
    return token, int(expires.total_seconds())


def decode_access_token(settings: Settings, token: str) -> AccessClaims | None:
    try:
        data = jwt.decode(
            token,
            settings.secret_key.get_secret_value(),
            algorithms=["HS256"],  # pinned: rejects "none" and algorithm confusion
            audience=settings.jwt_audience,
            issuer=settings.jwt_issuer,
            options={"require": ["exp", "iat", "sub", "sid", "org", "iss", "aud"]},
        )
        return AccessClaims(
            user_id=uuid.UUID(data["sub"]),
            org_id=uuid.UUID(data["org"]),
            session_id=uuid.UUID(data["sid"]),
            role=data.get("role"),
        )
    except (jwt.PyJWTError, ValueError, KeyError):
        return None
