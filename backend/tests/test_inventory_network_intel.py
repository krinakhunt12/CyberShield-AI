"""Device inventory, network view, intelligence summary, settings and alert date filtering."""
from datetime import datetime, timedelta, timezone

from tests.conftest import auth_header
from tests.test_agent_flow import send, setup  # noqa: F401  (shared fixture and helpers)

INVENTORY = {
    "os": {"name": "Windows 11 Pro", "version": "24H2", "build": "26300", "architecture": "AMD64"},
    "hardware": {"manufacturer": "Dell", "cpu_cores": 8, "ram_total_bytes": 16_000_000_000},
    "disks": [{"mount": "C:\\", "filesystem": "NTFS", "total_bytes": 500, "used_bytes": 100}],
    "security": {"firewall_enabled": True, "rdp_enabled": True},
    "software": [{"name": "Example", "version": "1.0"}],
}


def conn(**kw):
    return {"pid": 1, "process_name": "app.exe", "proto": "tcp", "local_addr": "10.0.0.2", "local_port": 50000,
            "remote_addr": "203.0.113.5", "remote_port": 443, "state": "ESTABLISHED", **kw}


def test_inventory_roundtrip_and_checks(setup):
    c, admin = setup["client"], setup["admin"]
    url = f"/api/v1/devices/{setup['reg']['device_id']}/inventory"
    assert c.get(url, headers=admin).json()["inventory"] is None
    assert c.post("/api/v1/agent/inventory", headers=setup["dev"], json=INVENTORY).status_code == 200
    assert c.post("/api/v1/agent/inventory", headers=setup["dev"], json=INVENTORY).status_code == 200  # replaces
    body = c.get(url, headers=admin).json()
    assert body["inventory"]["hardware"]["manufacturer"] == "Dell"
    status = {x["key"]: x["status"] for x in body["checks"]}
    assert status["firewall_enabled"] == "pass" and status["rdp_enabled"] == "fail" and status["secure_boot"] == "unknown"


def test_inventory_rejects_users_and_unknown_fields(setup):
    c = setup["client"]
    assert c.post("/api/v1/agent/inventory", headers=setup["admin"], json=INVENTORY).status_code == 401
    assert c.post("/api/v1/agent/inventory", headers=setup["dev"], json={"cmdline": "x"}).status_code == 422
    assert c.get(f"/api/v1/devices/{setup['reg']['device_id']}/inventory", headers=auth_header(c, "emp@orga.com")).status_code == 403


def test_network_uses_latest_snapshot_and_filters(setup):
    c, admin = setup["client"], setup["admin"]
    assert send(setup, connections=[conn(process_name="old.exe")]).status_code == 200
    later = (datetime.now(timezone.utc) + timedelta(seconds=5)).isoformat()
    listen = conn(process_name="srv.exe", local_addr="0.0.0.0", local_port=3389, remote_addr=None, remote_port=None, state="LISTEN")
    assert send(setup, collected_at=later, connections=[conn(), listen]).status_code == 200
    o = c.get("/api/v1/network/overview", headers=admin).json()
    assert (o["total"], o["established"], o["listening_total"], o["exposed"], o["remote_hosts"]) == (2, 1, 1, 1, 1)
    r = c.get("/api/v1/network/connections?state=LISTEN", headers=admin).json()
    assert r["total"] == 1 and r["items"][0]["process_name"] == "srv.exe"
    assert c.get("/api/v1/network/connections?q=old.exe", headers=admin).json()["total"] == 0


def test_intelligence_summary_and_date_filter(setup):
    c, admin = setup["client"], setup["admin"]
    proc = {"pid": 9, "ppid": 1, "name": "mimikatz.exe", "exe_path": "C:\\x\\mimikatz.exe"}
    assert send(setup, processes=[proc]).json()["alerts_created"] >= 1
    s = c.get("/api/v1/intelligence/summary?days=7", headers=admin).json()
    assert s["total"] >= 1 and s["previous_total"] == 0 and len(s["daily"]) == 7
    assert any(r["id"] == "PROC-002" and r["count"] == 1 for r in s["rules"])
    assert s["top_devices"][0]["hostname"] == "PC-01"
    past = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
    assert c.get(f"/api/v1/alerts?created_to={past}", headers=admin).json()["total"] == 0
    assert c.get(f"/api/v1/alerts?created_from={past}", headers=admin).json()["total"] == s["total"]


def test_settings_exposes_no_secrets(setup):
    c = setup["client"]
    assert c.get("/api/v1/settings").status_code == 401
    body = c.get("/api/v1/settings", headers=setup["admin"]).json()
    assert body["online_threshold_seconds"] > 0
    assert not any(k for k in body if "secret" in k or "database" in k or "password_" in k and k != "password_min_length")
