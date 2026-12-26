from sqlalchemy import select

from app.models import AuditLog
from tests.conftest import PASSWORD, auth_header, login

NEW_USER = {"email": "created@orga.com", "full_name": "Created User", "password": PASSWORD, "role": "employee"}


def test_employee_forbidden_on_admin_endpoints(client, world):
    h = auth_header(client, "emp@orga.com")
    assert client.get("/api/v1/users", headers=h).status_code == 403
    assert client.post("/api/v1/users", headers=h, json=NEW_USER).status_code == 403
    assert client.get("/api/v1/audit-logs", headers=h).status_code == 403
    assert client.get("/api/v1/organizations", headers=h).status_code == 403
    assert client.get("/api/v1/users/me", headers=h).status_code == 200


def test_security_admin_cannot_manage_organizations(client, world):
    h = auth_header(client, "admin@orga.com")
    assert client.get("/api/v1/organizations", headers=h).status_code == 403
    assert client.post("/api/v1/organizations", headers=h, json={"name": "Evil", "code": "evil"}).status_code == 403


def test_super_admin_creates_organization(client, world):
    h = auth_header(client, "root@orga.com")
    r = client.post("/api/v1/organizations", headers=h, json={"name": "Org C", "code": "org-c"})
    assert r.status_code == 201
    assert client.post("/api/v1/organizations", headers=h, json={"name": "Org C", "code": "org-c"}).status_code == 409
    assert client.post("/api/v1/organizations", headers=h, json={"name": "Bad", "code": "Bad Code!"}).status_code == 422


def test_user_list_is_tenant_scoped(client, world):
    h = auth_header(client, "admin@orga.com")
    emails = {u["email"] for u in client.get("/api/v1/users", headers=h).json()["items"]}
    assert "emp@orga.com" in emails and "emp@orgb.com" not in emails
    hs = auth_header(client, "root@orga.com")
    all_emails = {u["email"] for u in client.get("/api/v1/users", headers=hs).json()["items"]}
    assert {"emp@orga.com", "emp@orgb.com"} <= all_emails


def test_cross_tenant_access_returns_404_not_403(client, world):
    h = auth_header(client, "admin@orga.com")
    other = world["emp_b"].id
    for action in ("deactivate", "activate", "reject", "approve"):
        r = client.post(f"/api/v1/users/{other}/{action}", headers=h, json={} if action == "approve" else None)
        assert r.status_code == 404, action


def test_admin_cannot_create_user_in_other_org_or_escalate(client, world):
    h = auth_header(client, "admin@orga.com")
    r = client.post("/api/v1/users", headers=h, json={**NEW_USER, "organization_id": str(world["org_b"].id)})
    assert r.status_code == 403
    for role in ("super_admin", "security_admin"):
        r = client.post("/api/v1/users", headers=h, json={**NEW_USER, "role": role})
        assert r.status_code == 403, role
    assert client.post("/api/v1/users", headers=h, json=NEW_USER).status_code == 201


def test_admin_cannot_modify_peers_or_superiors(client, db, world):
    from tests.conftest import make_user

    peer = make_user(db, world["org_a"], "peer@orga.com", "security_admin")
    h = auth_header(client, "admin@orga.com")
    assert client.post(f"/api/v1/users/{peer.id}/deactivate", headers=h).status_code == 403
    assert client.post(f"/api/v1/users/{world['super'].id}/deactivate", headers=h).status_code == 403
    assert client.post(f"/api/v1/users/{world['admin_a'].id}/deactivate", headers=h).status_code == 400  # self


def test_super_admin_can_create_in_other_org_and_assign_roles(client, world):
    h = auth_header(client, "root@orga.com")
    r = client.post("/api/v1/users", headers=h, json={**NEW_USER, "role": "security_admin", "organization_id": str(world["org_b"].id)})
    assert r.status_code == 201 and r.json()["organization_id"] == str(world["org_b"].id)


def test_registration_approval_workflow(client, db, world):
    client.post("/api/v1/auth/register-request", json={"email": "new@orga.com", "full_name": "New Person", "password": PASSWORD, "organization_code": "org-a"})
    h = auth_header(client, "admin@orga.com")
    pending = client.get("/api/v1/users?status=pending", headers=h).json()["items"]
    assert [p["email"] for p in pending] == ["new@orga.com"]
    uid = pending[0]["id"]
    assert client.post(f"/api/v1/users/{uid}/approve", headers=h, json={"role": "security_admin"}).status_code == 403  # escalation
    r = client.post(f"/api/v1/users/{uid}/approve", headers=h, json={"role": "employee"})
    assert r.status_code == 200 and r.json()["status"] == "active" and r.json()["role"] == "employee"
    assert login(client, "new@orga.com").status_code == 200
    assert client.post(f"/api/v1/users/{uid}/approve", headers=h, json={"role": "employee"}).status_code == 409


def test_other_org_admin_cannot_approve_foreign_pending_user(client, world):
    client.post("/api/v1/auth/register-request", json={"email": "new@orga.com", "full_name": "New Person", "password": PASSWORD, "organization_code": "org-a"})
    hb = auth_header(client, "admin@orgb.com")
    assert client.get("/api/v1/users?status=pending", headers=hb).json()["total"] == 0


def test_audit_logs_scoped_and_record_admin_actions(client, db, world):
    ha = auth_header(client, "admin@orga.com")
    hb = auth_header(client, "admin@orgb.com")
    client.post("/api/v1/users", headers=ha, json=NEW_USER)
    a_logs = client.get("/api/v1/audit-logs", headers=ha).json()
    b_logs = client.get("/api/v1/audit-logs", headers=hb).json()
    assert any(i["action"] == "user.created" for i in a_logs["items"])
    assert b_logs["total"] == 0
    # org filter param is ignored for non-super admins
    assert client.get(f"/api/v1/audit-logs?organization_id={world['org_a'].id}", headers=hb).json()["total"] == 0
    row = db.scalar(select(AuditLog).where(AuditLog.action == "user.created"))
    assert "password" not in str(row.details).lower() or "[REDACTED]" in str(row.details)
    assert PASSWORD not in str(row.details)


def test_pagination_is_bounded(client, world):
    h = auth_header(client, "admin@orga.com")
    r = client.get("/api/v1/users?page_size=100000&page=-5", headers=h).json()
    assert r["page_size"] == 100 and r["page"] == 1
