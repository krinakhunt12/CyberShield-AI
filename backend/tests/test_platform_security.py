import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.core.logging import scrub_data, scrub_text
from app.core.security import password_policy_errors
from tests.conftest import CSRF, auth_header, login


def test_security_headers_present(client):
    r = client.get("/health")
    h = r.headers
    assert h["x-content-type-options"] == "nosniff" and h["x-frame-options"] == "DENY"
    assert "frame-ancestors 'none'" in h["content-security-policy"]
    assert h["referrer-policy"] == "no-referrer" and h["x-request-id"]
    assert client.post("/api/v1/auth/login", json={"email": "a@b.co", "password": "x"}).headers["cache-control"] == "no-store"


def test_cors_only_allows_configured_origin(client):
    ok = client.options("/api/v1/auth/login", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert ok.headers.get("access-control-allow-credentials") == "true"
    bad = client.options("/api/v1/auth/login", headers={"Origin": "http://evil.example", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in bad.headers


def test_errors_do_not_leak_internals(client, world, monkeypatch):
    r = client.get("/api/v1/nope")
    assert r.status_code == 404 and set(r.json()["error"]) == {"code", "message", "request_id", "details"}
    from app.services import auth as svc

    def boom(*a, **k):
        raise RuntimeError("SELECT * FROM users secret-db-detail")

    monkeypatch.setattr(svc, "login", boom)
    from fastapi.testclient import TestClient
    from app.main import create_app

    with TestClient(create_app(), raise_server_exceptions=False) as c:
        r = c.post("/api/v1/auth/login", json={"email": "a@b.co", "password": "x"})
    assert r.status_code == 500 and "secret-db-detail" not in r.text and "Traceback" not in r.text


def test_oversized_body_rejected(client):
    r = client.post("/api/v1/auth/login", content=b"x" * 10, headers={"Content-Length": "99999999", "Content-Type": "application/json"})
    assert r.status_code == 413


def test_unknown_fields_rejected(client):
    r = client.post("/api/v1/auth/login", json={"email": "a@b.co", "password": "x", "role": "super_admin"})
    assert r.status_code == 422


def test_sql_injection_payloads_are_inert(client, world):
    for payload in ("' OR '1'='1", "admin@orga.com'--", "x@y.co'; DROP TABLE users;--"):
        assert login(client, payload, "whatever").status_code in (401, 422)
    h = auth_header(client, "admin@orga.com")
    assert client.get("/api/v1/users", params={"q": "' OR 1=1 --"}, headers=h).status_code == 200
    assert client.get("/api/v1/users", params={"status": "active' OR '1'='1"}, headers=h).status_code == 422


def test_log_scrubbing():
    assert "hunter2" not in scrub_text('login failed password=hunter2 for user')
    assert "abc.def.ghi" not in scrub_text("Authorization: Bearer abc.def.ghi")
    d = scrub_data({"email": "a@b.co", "password": "x", "nested": {"refresh_token": "y"}})
    assert d["password"] == d["nested"]["refresh_token"] == "[REDACTED]" and d["email"] == "a@b.co"


def test_production_refuses_weak_or_default_secret():
    with pytest.raises(ValidationError):
        Settings(environment="production", secret_key="dev-only-insecure-key-change-me-0123456789abcdef")
    with pytest.raises(ValidationError):
        Settings(environment="production", secret_key="short")
    ok = Settings(environment="production", secret_key="x" * 40)
    assert ok.cookie_secure is True and ok.enable_docs is False


def test_cors_wildcard_rejected():
    with pytest.raises(ValidationError):
        Settings(cors_origins="*")


def test_password_policy(settings):
    assert password_policy_errors("Str0ng!Passphrase-42", settings, "bob@x.com") == []
    assert password_policy_errors("short1!A", settings)
    assert password_policy_errors("alllowercaseletters", settings)
    assert password_policy_errors("Bobsmith!Passw0rd1", settings, "bobsmith@x.com")  # contains email name


def test_health_and_ready(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/ready").json() == {"status": "ready"}


@pytest.mark.parametrize("key", ["", "dev-only-insecure-key-change-me-0123456789abcdef"])
def test_unset_secret_key_is_replaced_outside_production(key):
    from app.core.config import Settings

    first = Settings(environment="development", secret_key=key).secret_key.get_secret_value()
    second = Settings(environment="development", secret_key=key).secret_key.get_secret_value()
    assert first != key and len(first) >= 32 and first != second

