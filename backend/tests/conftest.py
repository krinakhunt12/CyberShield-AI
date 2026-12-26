import atexit
import os
import shutil
import tempfile
from pathlib import Path

# A file database, not in-memory: in-memory SQLite shares one connection between all threads,
# and concurrent requests (e.g. two WebSocket logins) on it can segfault the interpreter.
_db_dir = tempfile.mkdtemp(prefix="cybershield-test-")
atexit.register(shutil.rmtree, _db_dir, ignore_errors=True)

# Must be set before the app is imported.
os.environ.update(
    ENVIRONMENT="test",
    DATABASE_URL=f"sqlite:///{Path(_db_dir, 'test.db').as_posix()}",
    SECRET_KEY="test-secret-key-that-is-long-enough-0123456789",
    AUTO_SEED="false",
    CORS_ORIGINS="http://localhost:5173",
    RATE_LIMIT_LOGIN="1000",
    RATE_LIMIT_SENSITIVE="1000",
)

import pytest
from fastapi.testclient import TestClient

from app.core import security
from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.database.session import Base, get_engine, get_sessionmaker
from app.main import create_app
from app.models import Organization, RoleName, User, UserStatus
from app.repositories import users as repo
from app.services.bootstrap import seed_roles

PASSWORD = "Str0ng!Passphrase-42"
CSRF = {"X-Requested-With": "CyberShield-Web", "Origin": "http://localhost:5173"}


@pytest.fixture(autouse=True)
def _db():
    Base.metadata.drop_all(get_engine())
    Base.metadata.create_all(get_engine())
    limiter.reset()
    with get_sessionmaker()() as db:
        seed_roles(db)
    yield


@pytest.fixture
def settings():
    return get_settings()


@pytest.fixture
def client():
    with TestClient(create_app(), base_url="http://localhost") as c:
        yield c


@pytest.fixture
def db():
    with get_sessionmaker()() as s:
        yield s


def make_user(db, org: Organization, email: str, role: str | None, *, status=UserStatus.active.value, password=PASSWORD) -> User:
    u = User(organization_id=org.id, email=email, full_name=email.split("@")[0].title(), password_hash=security.hash_password(password), status=status)
    if role:
        u.roles = [repo.get_role(db, role)]
    db.add(u)
    db.commit()
    return u


@pytest.fixture
def orgs(db):
    a, b = Organization(name="Org A", code="org-a"), Organization(name="Org B", code="org-b")
    db.add_all([a, b])
    db.commit()
    return a, b


@pytest.fixture
def world(db, orgs):
    a, b = orgs
    return {
        "org_a": a, "org_b": b,
        "super": make_user(db, a, "root@orga.com", RoleName.super_admin.value),
        "admin_a": make_user(db, a, "admin@orga.com", RoleName.security_admin.value),
        "emp_a": make_user(db, a, "emp@orga.com", RoleName.employee.value),
        "admin_b": make_user(db, b, "admin@orgb.com", RoleName.security_admin.value),
        "emp_b": make_user(db, b, "emp@orgb.com", RoleName.employee.value),
    }


def login(client, email, password=PASSWORD):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})


def auth_header(client, email) -> dict:
    r = login(client, email)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}
