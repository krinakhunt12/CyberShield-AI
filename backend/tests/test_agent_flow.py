import uuid
from datetime import datetime, timezone

import pytest

from app.detection import rules
from tests.conftest import auth_header


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def enroll(client, header, label="t"):
    r = client.post("/api/v1/devices/enrollment-tokens", headers=header, json={"label": label})
    assert r.status_code == 201, r.text
    return r.json()["token"]


def register(client, token, uid=None, host="PC-01", synthetic=False):
    r = client.post("/api/v1/agent/register", json={"enrollment_token": token, "device_uid": uid or uuid.uuid4().hex, "hostname": host, "os_info": "Windows 11", "agent_version": "0.1.0", "synthetic": synthetic})
    return r


def dev_header(reg):
    return {"Authorization": f"Device {reg['device_id']}.{reg['device_secret']}"}


def batch(**kw):
    b = {"batch_id": uuid.uuid4().hex, "collected_at": now_iso()}
    b.update(kw)
    return b


METRICS = {"cpu_percent": 12.5, "ram_percent": 40.0, "disk_percent": 55.0, "net_bytes_sent": 100, "net_bytes_recv": 200}


@pytest.fixture
def setup(client, world):
    h = auth_header(client, "admin@orga.com")
    reg = register(client, enroll(client, h)).json()
    return {"admin": h, "dev": dev_header(reg), "reg": reg, "client": client, "world": world}


def send(s, **kw):
    return s["client"].post("/api/v1/agent/telemetry", headers=s["dev"], json=batch(**kw))


# ------------------------------------------------------------------ enrolment & device auth
def test_only_admins_create_enrollment_tokens(client, world):
    assert client.post("/api/v1/devices/enrollment-tokens", headers=auth_header(client, "emp@orga.com"), json={}).status_code == 403
    assert client.post("/api/v1/devices/enrollment-tokens", json={}).status_code == 401


def test_enrollment_token_single_use_and_invalid_rejected(client, world):
    h = auth_header(client, "admin@orga.com")
    t = enroll(client, h)
    assert register(client, t).status_code == 201
    assert register(client, t).status_code == 401  # single use
    assert register(client, "x" * 40).status_code == 401


def test_expired_enrollment_token_rejected(client, db, world):
    from datetime import timedelta

    from app.core import security
    from app.models import EnrollmentToken

    h = auth_header(client, "admin@orga.com")
    t = enroll(client, h)
    row = db.query(EnrollmentToken).one()
    row.expires_at = security.utcnow() - timedelta(minutes=1)
    db.commit()
    assert register(client, t).status_code == 401


def test_secret_is_hashed_and_device_auth_is_strict(setup, db):
    from app.models import DeviceCredential

    c, reg = setup["client"], setup["reg"]
    cred = db.query(DeviceCredential).one()
    assert reg["device_secret"] not in cred.secret_hash and len(cred.secret_hash) == 64
    ep = "/api/v1/agent/heartbeat"
    assert c.post(ep, headers=setup["dev"]).status_code == 200
    assert c.post(ep).status_code == 401
    assert c.post(ep, headers={"Authorization": f"Device {reg['device_id']}.wrong"}).status_code == 401
    assert c.post(ep, headers={"Authorization": f"Device {uuid.uuid4()}.{reg['device_secret']}"}).status_code == 401
    assert c.post(ep, headers={"Authorization": "Device garbage"}).status_code == 401
    # user JWT is not a device credential and vice versa
    assert c.post(ep, headers=setup["admin"]).status_code == 401
    assert c.get("/api/v1/devices", headers=setup["dev"]).status_code == 401


def test_revoked_device_loses_access(setup):
    c = setup["client"]
    assert c.post(f"/api/v1/devices/{setup['reg']['device_id']}/revoke", headers=setup["admin"]).status_code == 200
    assert c.post("/api/v1/agent/heartbeat", headers=setup["dev"]).status_code == 401
    assert send(setup, metrics=METRICS).status_code == 401


def test_duplicate_device_uid_conflict(client, world):
    h = auth_header(client, "admin@orga.com")
    assert register(client, enroll(client, h), uid="same-uid-12345").status_code == 201
    assert register(client, enroll(client, h), uid="same-uid-12345").status_code == 409


# ------------------------------------------------------------------ telemetry
def test_telemetry_stored_and_device_online(setup):
    c = setup["client"]
    r = send(setup, metrics=METRICS, processes=[{"pid": 4, "name": "System", "cpu_percent": 1, "memory_percent": 0.1}],
             connections=[{"proto": "tcp", "local_addr": "10.0.0.2", "local_port": 50000, "remote_addr": "93.184.216.34", "remote_port": 443, "state": "ESTABLISHED", "pid": 4, "process_name": "System"}])
    assert r.json() == {"accepted": True, "duplicate": False, "alerts_created": 0}
    d = c.get(f"/api/v1/devices/{setup['reg']['device_id']}", headers=setup["admin"]).json()
    assert d["device"]["online"] is True and d["device"]["cpu_percent"] == 12.5
    assert len(d["metrics"]) == 1 and len(d["processes"]) == 1 and len(d["connections"]) == 1
    lst = c.get("/api/v1/devices", headers=setup["admin"]).json()
    assert lst["total"] == 1 and lst["items"][0]["hostname"] == "PC-01"


def test_batch_is_idempotent(setup):
    b = batch(metrics=METRICS)
    c = setup["client"]
    assert c.post("/api/v1/agent/telemetry", headers=setup["dev"], json=b).json()["duplicate"] is False
    assert c.post("/api/v1/agent/telemetry", headers=setup["dev"], json=b).json()["duplicate"] is True
    d = c.get(f"/api/v1/devices/{setup['reg']['device_id']}", headers=setup["admin"]).json()
    assert len(d["metrics"]) == 1


@pytest.mark.parametrize("payload", [
    {"metrics": {**METRICS, "cpu_percent": 250}},
    {"connections": [{"proto": "tcp", "local_addr": "a", "local_port": 70000}]},
    {"usb_events": [{"event": "connected", "vendor_id": "zzzz", "product_id": "0001", "timestamp": "2026-01-01T00:00:00+00:00"}]},
    {"processes": [{"pid": 1, "name": "x", "evil_extra": 1}]},
    {"unknown_top_level": 1},
])
def test_telemetry_validation_rejects_bad_input(setup, payload):
    assert send(setup, **payload).status_code == 422


def test_naive_timestamp_rejected(setup):
    r = setup["client"].post("/api/v1/agent/telemetry", headers=setup["dev"], json={"batch_id": uuid.uuid4().hex, "collected_at": "2026-01-01T00:00:00"})
    assert r.status_code == 422


def test_batch_size_limits(setup):
    procs = [{"pid": i, "name": "p.exe"} for i in range(501)]
    assert send(setup, processes=procs).status_code == 422


# ------------------------------------------------------------------ detections & alerts
USB = {"event": "connected", "vendor_id": "0951", "product_id": "1666", "serial": "ABC123", "name": "Kingston DataTraveler", "timestamp": "2026-01-01T00:00:00+00:00"}


def test_unapproved_usb_raises_alert_then_approval_silences_it(setup):
    c, a = setup["client"], setup["admin"]
    assert send(setup, usb_events=[USB]).json()["alerts_created"] == 1
    assert send(setup, usb_events=[USB]).json()["alerts_created"] == 0  # duplicate suppression
    alerts = c.get("/api/v1/alerts", headers=a).json()["items"]
    assert alerts[0]["rule_id"] == "USB-001" and alerts[0]["severity"] == "high" and alerts[0]["device_hostname"] == "PC-01"
    assert "T1091" in alerts[0]["mitre"] and alerts[0]["recommendations"]
    usb = c.get("/api/v1/usb/devices", headers=a).json()["items"][0]
    assert usb["status"] == "unapproved"
    assert c.post(f"/api/v1/usb/devices/{usb['id']}/decision", headers=a, json={"status": "approved"}).json()["status"] == "approved"
    # resolve existing alert; approved device no longer alerts
    c.post(f"/api/v1/alerts/{alerts[0]['id']}/status", headers=a, json={"status": "acknowledged"})
    c.post(f"/api/v1/alerts/{alerts[0]['id']}/status", headers=a, json={"status": "resolved"})
    assert send(setup, usb_events=[USB]).json()["alerts_created"] == 0


def test_blocked_usb_is_critical(setup):
    c, a = setup["client"], setup["admin"]
    send(setup, usb_events=[{**USB, "event": "disconnected"}])  # registers the device record without alerting
    usb = c.get("/api/v1/usb/devices", headers=a).json()["items"][0]
    c.post(f"/api/v1/usb/devices/{usb['id']}/decision", headers=a, json={"status": "blocked"})
    send(setup, usb_events=[USB])
    assert c.get("/api/v1/alerts", headers=a).json()["items"][0]["severity"] == "critical"


def test_employee_cannot_decide_usb(setup):
    c = setup["client"]
    send(setup, usb_events=[USB])
    usb = c.get("/api/v1/usb/devices", headers=setup["admin"]).json()["items"][0]
    e = auth_header(c, "emp@orga.com")
    assert c.post(f"/api/v1/usb/devices/{usb['id']}/decision", headers=e, json={"status": "approved"}).status_code == 403


def test_process_rules_fire(setup):
    procs = [
        {"pid": 10, "name": "mimikatz.exe", "exe_path": "C:\\Tools\\mimikatz.exe"},
        {"pid": 11, "name": "update.exe", "exe_path": "C:\\Users\\bob\\AppData\\Local\\Temp\\update.exe"},
        {"pid": 12, "name": "chrome.exe", "exe_path": "C:\\Program Files\\Google\\Chrome\\chrome.exe"},
    ]
    assert send(setup, processes=procs).json()["alerts_created"] == 2
    items = setup["client"].get("/api/v1/alerts?sort=-severity", headers=setup["admin"]).json()["items"]
    assert [i["rule_id"] for i in items] == ["PROC-002", "PROC-001"] and items[0]["severity"] == "critical"


def test_sustained_cpu_needs_three_samples(setup):
    hot = {**METRICS, "cpu_percent": 99}
    assert send(setup, metrics=hot).json()["alerts_created"] == 0
    assert send(setup, metrics=hot).json()["alerts_created"] == 0
    assert send(setup, metrics=hot).json()["alerts_created"] == 1


def test_connection_fanout_rule():
    conns = [{"pid": 7, "process_name": "scan.exe", "remote_addr": f"10.0.0.{i}", "remote_port": 22 + i} for i in range(45)]
    out = rules.rule_connection_fanout(conns)
    assert len(out) == 1 and out[0].rule_id == "NET-001" and "T1046" in out[0].mitre
    assert rules.rule_connection_fanout(conns[:10]) == []


def test_alert_workflow_notes_and_timeline(setup):
    c, a = setup["client"], setup["admin"]
    send(setup, usb_events=[USB])
    aid = c.get("/api/v1/alerts", headers=a).json()["items"][0]["id"]
    st = lambda s, **k: c.post(f"/api/v1/alerts/{aid}/status", headers=a, json={"status": s, **k})
    assert st("resolved").status_code == 400  # new -> resolved not allowed
    assert st("acknowledged").status_code == 200
    assert c.get(f"/api/v1/alerts/{aid}", headers=a).json()["assigned_to"] == str(setup["world"]["admin_a"].id)
    assert st("investigating").status_code == 200
    assert c.post(f"/api/v1/alerts/{aid}/notes", headers=a, json={"body": "Spoke with user"}).status_code == 201
    assert st("false_positive", comment="Employee's own stick").status_code == 200
    tl = c.get(f"/api/v1/alerts/{aid}/timeline", headers=a).json()
    kinds = [t["kind"] for t in tl]
    assert kinds.count("status") == 3 and "note" in kinds and tl[0]["author_name"]
    assert c.get("/api/v1/alerts?status=open", headers=a).json()["total"] == 0


def test_assignee_must_be_same_org_admin(setup):
    c, a, w = setup["client"], setup["admin"], setup["world"]
    send(setup, usb_events=[USB])
    aid = c.get("/api/v1/alerts", headers=a).json()["items"][0]["id"]
    assert c.post(f"/api/v1/alerts/{aid}/assign", headers=a, json={"user_id": str(w["admin_b"].id)}).status_code == 400
    assert c.post(f"/api/v1/alerts/{aid}/assign", headers=a, json={"user_id": str(w["emp_a"].id)}).status_code == 400
    assert c.post(f"/api/v1/alerts/{aid}/assign", headers=a, json={"user_id": str(w["admin_a"].id)}).status_code == 200


# ------------------------------------------------------------------ isolation & RBAC
def test_cross_tenant_isolation_for_devices_alerts_usb(setup):
    c, w = setup["client"], setup["world"]
    send(setup, usb_events=[USB], metrics=METRICS)
    hb = auth_header(c, "admin@orgb.com")
    assert c.get("/api/v1/devices", headers=hb).json()["total"] == 0
    assert c.get("/api/v1/alerts", headers=hb).json()["total"] == 0
    assert c.get("/api/v1/usb/devices", headers=hb).json()["total"] == 0
    did = setup["reg"]["device_id"]
    assert c.get(f"/api/v1/devices/{did}", headers=hb).status_code == 404
    assert c.post(f"/api/v1/devices/{did}/revoke", headers=hb).status_code == 404
    aid = c.get("/api/v1/alerts", headers=setup["admin"]).json()["items"][0]["id"]
    assert c.get(f"/api/v1/alerts/{aid}", headers=hb).status_code == 404
    assert c.post(f"/api/v1/alerts/{aid}/status", headers=hb, json={"status": "acknowledged"}).status_code == 404
    usb = c.get("/api/v1/usb/devices", headers=setup["admin"]).json()["items"][0]["id"]
    assert c.post(f"/api/v1/usb/devices/{usb}/decision", headers=hb, json={"status": "approved"}).status_code == 404
    # super admin sees everything
    hs = auth_header(c, "root@orga.com")
    assert c.get("/api/v1/devices", headers=hs).json()["total"] == 1


def test_employee_cannot_read_devices_or_alerts(setup):
    c = setup["client"]
    e = auth_header(c, "emp@orga.com")
    for path in ("/api/v1/devices", "/api/v1/alerts", "/api/v1/dashboard/summary", "/api/v1/usb/devices"):
        assert c.get(path, headers=e).status_code == 403, path


def test_dashboard_summary_and_risk(setup):
    c, a = setup["client"], setup["admin"]
    send(setup, metrics=METRICS, usb_events=[USB], processes=[{"pid": 1, "name": "mimikatz.exe"}])
    s = c.get("/api/v1/dashboard/summary", headers=a).json()
    assert s["devices"] == {"total": 1, "online": 1, "offline": 0}
    assert s["alerts"]["open"] == 2 and s["alerts"]["critical_open"] == 1
    assert len(s["alerts_by_hour"]) == 24 and sum(h["critical"] for h in s["alerts_by_hour"]) == 1
    assert s["highest_device_risk"] == {"score": 65, "level": "high"}  # 40 (critical) + 25 (high)
    assert s["top_risk_devices"][0]["risk_score"] == 65 and len(s["recent_alerts"]) == 2


def test_synthetic_devices_are_labelled(client, world):
    h = auth_header(client, "admin@orga.com")
    reg = register(client, enroll(client, h), host="SYNTHETIC-DEMO", synthetic=True).json()
    r = client.post("/api/v1/agent/telemetry", headers=dev_header(reg), json=batch(usb_events=[USB]))
    assert r.status_code == 200
    assert client.get("/api/v1/devices", headers=h).json()["items"][0]["is_synthetic"] is True
    assert client.get("/api/v1/alerts", headers=h).json()["items"][0]["is_synthetic"] is True


def test_retention_purge(setup, db):
    from datetime import timedelta

    from app.core import security
    from app.models import DeviceMetric
    from app.services.telemetry import purge_old

    send(setup, metrics=METRICS)
    m = db.query(DeviceMetric).one()
    m.ts = security.utcnow() - timedelta(days=30)
    db.commit()
    assert purge_old(db, 7) >= 1 and db.query(DeviceMetric).count() == 0


# ------------------------------------------------------------------ websocket
def test_websocket_requires_auth_and_origin(setup):
    from starlette.websockets import WebSocketDisconnect

    c = setup["client"]
    with pytest.raises(WebSocketDisconnect):
        with c.websocket_connect("/api/v1/ws/alerts", headers={"origin": "http://evil.example"}) as ws:
            ws.receive_json()
    with c.websocket_connect("/api/v1/ws/alerts", headers={"origin": "http://localhost:5173"}) as ws:
        ws.send_json({"token": "garbage"})
        with pytest.raises(WebSocketDisconnect):
            ws.receive_json()


def test_websocket_pushes_alert_to_same_org_only(setup):
    c = setup["client"]
    tok = setup["admin"]["Authorization"].split()[1]
    tok_b = auth_header(c, "admin@orgb.com")["Authorization"].split()[1]
    hdr = {"origin": "http://localhost:5173"}
    with c.websocket_connect("/api/v1/ws/alerts", headers=hdr) as ws, c.websocket_connect("/api/v1/ws/alerts", headers=hdr) as ws_b:
        ws.send_json({"token": tok})
        ws_b.send_json({"token": tok_b})
        assert ws.receive_json() == {"type": "ready"} and ws_b.receive_json() == {"type": "ready"}
        send(setup, usb_events=[USB])
        seen = set()
        for _ in range(3):
            m = ws.receive_json()
            seen.add(m["type"])
            if "alert.created" in seen:
                break
        assert "alert.created" in seen


def test_process_rule_ignores_developer_virtualenvs():
    procs = [
        {"pid": 1, "name": "python.exe", "exe_path": "C:\\Users\\bob\\Downloads\\proj\\.venv\\Scripts\\python.exe"},
        {"pid": 2, "name": "node.exe", "exe_path": "C:\\Users\\bob\\Downloads\\app\\node_modules\\.bin\\node.exe"},
        {"pid": 3, "name": "setup.exe", "exe_path": "C:\\Users\\bob\\Downloads\\setup.exe"},
    ]
    out = rules.rules_process(procs)
    assert [a.title.split(": ")[1] for a in out] == ["setup.exe"]


def test_fanout_ignores_unattributed_sockets():
    conns = [{"pid": 0, "process_name": None, "remote_addr": f"10.0.0.{i}", "remote_port": 1000 + i} for i in range(80)]
    assert rules.rule_connection_fanout(conns) == []
