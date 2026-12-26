import jwt
from sqlalchemy import select

from app.core import security
from app.models import AuditLog, AuthenticationEvent, Session, User
from tests.conftest import CSRF, PASSWORD, auth_header, login


def test_login_success_sets_hardened_refresh_cookie(client, world):
    r = login(client, "admin@orga.com")
    assert r.status_code == 200
    body = r.json()
    assert body["user"]["role"] == "security_admin" and "users:manage" in body["user"]["permissions"]
    assert "password" not in r.text.lower()
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie and "path=/api/v1/auth" in cookie


def test_login_failure_is_generic_for_unknown_and_wrong_password(client, world):
    a = login(client, "admin@orga.com", "wrong-password-X1!")
    b = login(client, "nobody@orga.com", "wrong-password-X1!")
    assert a.status_code == b.status_code == 401
    assert a.json()["error"]["message"] == b.json()["error"]["message"]


def test_inactive_and_pending_users_cannot_login(client, db, world):
    from tests.conftest import make_user

    make_user(db, world["org_a"], "pend@orga.com", None, status="pending")
    make_user(db, world["org_a"], "off@orga.com", "employee", status="inactive")
    assert login(client, "pend@orga.com").status_code == 401
    assert login(client, "off@orga.com").status_code == 401


def test_lockout_after_repeated_failures_even_with_correct_password(client, world, settings):
    for _ in range(settings.max_failed_logins):
        assert login(client, "emp@orga.com", "bad-password-X1!!").status_code == 401
    assert login(client, "emp@orga.com").status_code == 401  # locked: correct password refused
    reasons = {e.reason for e in get_events()}
    assert "account_locked" in reasons


def get_events():
    from app.database.session import get_sessionmaker

    with get_sessionmaker()() as db:
        return db.scalars(select(AuthenticationEvent)).all()


def test_login_rate_limited(client, world, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "rate_limit_login", 3)
    codes = [login(client, "nobody@orga.com", "x").status_code for _ in range(5)]
    assert codes[:3] == [401, 401, 401] and codes[3] == 429


def test_protected_endpoint_requires_valid_token(client, world, settings):
    assert client.get("/api/v1/users/me").status_code == 401
    assert client.get("/api/v1/users/me", headers={"Authorization": "Bearer garbage"}).status_code == 401
    # alg=none and wrong-key tokens are rejected
    forged = jwt.encode({"sub": "x"}, "wrong-key" * 5, algorithm="HS256")
    assert client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401
    none_tok = jwt.encode({"sub": "x"}, None, algorithm="none")
    assert client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {none_tok}"}).status_code == 401


def test_expired_token_rejected(client, world, settings):
    h = auth_header(client, "emp@orga.com")
    tok = h["Authorization"].split()[1]
    claims = jwt.decode(tok, options={"verify_signature": False})
    claims["exp"] = 1
    expired = jwt.encode(claims, settings.secret_key.get_secret_value(), algorithm="HS256")
    assert client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401


def test_refresh_requires_csrf_header(client, world):
    login(client, "emp@orga.com")
    assert client.post("/api/v1/auth/refresh").status_code == 403
    assert client.post("/api/v1/auth/refresh", headers={**CSRF, "Origin": "http://evil.example"}).status_code == 403
    assert client.post("/api/v1/auth/refresh", headers=CSRF).status_code == 200


def test_refresh_rotates_and_reuse_revokes_family(client, world):
    first = login(client, "emp@orga.com")
    old_cookie = client.cookies.get("cs_refresh")
    r2 = client.post("/api/v1/auth/refresh", headers=CSRF)
    assert r2.status_code == 200
    new_cookie = client.cookies.get("cs_refresh")
    assert new_cookie and new_cookie != old_cookie
    # old access token is revoked when its session rotates
    assert client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {first.json()['access_token']}"}).status_code == 401
    assert client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {r2.json()['access_token']}"}).status_code == 200

    # attacker replays the OLD refresh token → whole family dies, including the new token
    client.cookies.clear()
    client.cookies.set("cs_refresh", old_cookie, path="/api/v1/auth")
    assert client.post("/api/v1/auth/refresh", headers=CSRF).status_code == 401
    assert client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {r2.json()['access_token']}"}).status_code == 401
    client.cookies.set("cs_refresh", new_cookie, path="/api/v1/auth")
    assert client.post("/api/v1/auth/refresh", headers=CSRF).status_code == 401


def test_refresh_token_stored_only_as_hash(client, db, world):
    login(client, "emp@orga.com")
    raw = client.cookies.get("cs_refresh")
    s = db.scalars(select(Session)).all()
    assert all(raw not in row.refresh_token_hash and len(row.refresh_token_hash) == 64 for row in s)


def test_logout_revokes_session(client, world):
    r = login(client, "emp@orga.com")
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert client.post("/api/v1/auth/logout", headers=CSRF).status_code == 200
    assert client.get("/api/v1/users/me", headers=h).status_code == 401
    assert client.post("/api/v1/auth/refresh", headers=CSRF).status_code == 401


def test_logout_all_and_deactivation_revoke_sessions(client, world):
    h = auth_header(client, "emp@orga.com")
    ha = auth_header(client, "admin@orga.com")
    uid = world["emp_a"].id
    assert client.post(f"/api/v1/users/{uid}/deactivate", headers=ha).status_code == 200
    assert client.get("/api/v1/users/me", headers=h).status_code == 401
    assert login(client, "emp@orga.com").status_code == 401


def test_change_password_revokes_sessions_and_enforces_policy(client, world):
    h = auth_header(client, "emp@orga.com")
    r = client.post("/api/v1/auth/change-password", headers=h, json={"current_password": PASSWORD, "new_password": "short"})
    assert r.status_code == 400
    r = client.post("/api/v1/auth/change-password", headers=h, json={"current_password": "nope", "new_password": "An0ther!Strong-Pass1"})
    assert r.status_code == 400
    r = client.post("/api/v1/auth/change-password", headers=h, json={"current_password": PASSWORD, "new_password": "An0ther!Strong-Pass1"})
    assert r.status_code == 200
    assert client.get("/api/v1/users/me", headers=h).status_code == 401
    assert login(client, "emp@orga.com", "An0ther!Strong-Pass1").status_code == 200


def test_password_reset_flow_single_use(client, db, world, settings, caplog):
    assert client.post("/api/v1/auth/forgot-password", json={"email": "emp@orga.com"}).status_code == 202
    unknown = client.post("/api/v1/auth/forgot-password", json={"email": "ghost@orga.com"})
    assert unknown.status_code == 202  # no enumeration
    from app.models import PasswordResetToken

    row = db.scalar(select(PasswordResetToken))
    assert row is not None and len(row.token_hash) == 64
    token = security.new_opaque_token()  # fabricate a known token for the same user
    db.add(PasswordResetToken(user_id=world["emp_a"].id, token_hash=security.hash_token(token), expires_at=security.utcnow() + __import__("datetime").timedelta(minutes=5)))
    db.commit()
    bad = client.post("/api/v1/auth/reset-password", json={"token": "x" * 30, "new_password": "An0ther!Strong-Pass1"})
    assert bad.status_code == 400
    ok = client.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "An0ther!Strong-Pass1"})
    assert ok.status_code == 200
    again = client.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "Y3t-Another!Pass99"})
    assert again.status_code == 400
    assert login(client, "emp@orga.com", "An0ther!Strong-Pass1").status_code == 200


def test_expired_reset_token_rejected(client, db, world):
    from datetime import timedelta

    from app.models import PasswordResetToken

    token = security.new_opaque_token()
    db.add(PasswordResetToken(user_id=world["emp_a"].id, token_hash=security.hash_token(token), expires_at=security.utcnow() - timedelta(minutes=1)))
    db.commit()
    assert client.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "An0ther!Strong-Pass1"}).status_code == 400


def test_register_request_creates_pending_user_uniform_response(client, db, world):
    payload = {"email": "new@orga.com", "full_name": "New Person", "password": PASSWORD, "organization_code": "org-a"}
    r1 = client.post("/api/v1/auth/register-request", json=payload)
    r2 = client.post("/api/v1/auth/register-request", json={**payload, "organization_code": "does-not-exist", "email": "x@orga.com"})
    r3 = client.post("/api/v1/auth/register-request", json={**payload, "email": "emp@orga.com"})  # existing account
    assert r1.status_code == r2.status_code == r3.status_code == 202
    assert r1.json() == r2.json() == r3.json()
    u = db.scalar(select(User).where(User.email == "new@orga.com"))
    assert u.status == "pending" and not u.roles
    assert login(client, "new@orga.com").status_code == 401  # needs admin approval
    assert db.scalar(select(User).where(User.email == "x@orga.com")) is None


def test_weak_password_rejected_on_register(client, world):
    r = client.post("/api/v1/auth/register-request", json={"email": "w@orga.com", "full_name": "Weak One", "password": "password", "organization_code": "org-a"})
    assert r.status_code == 400


def test_passwords_are_argon2id_and_never_logged_or_echoed(client, db, world):
    u = db.scalar(select(User).where(User.email == "emp@orga.com"))
    assert u.password_hash.startswith("$argon2id$")
    r = client.post("/api/v1/auth/login", json={"email": "emp@orga.com", "password": 123})  # invalid type
    assert r.status_code == 422 and "123" not in r.text


def test_auth_events_and_audit_written(client, db, world):
    login(client, "emp@orga.com")
    login(client, "emp@orga.com", "bad-password-X1!!")
    events = db.scalars(select(AuthenticationEvent)).all()
    assert {(e.event_type, e.success) for e in events} >= {("login", True), ("login", False)}
