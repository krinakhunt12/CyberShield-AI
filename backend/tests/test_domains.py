import pytest

from app.services import domains
from tests.conftest import auth_header
from tests.test_agent_flow import batch, dev_header, enroll, register

FAKE = {"93.184.216.34": ("edge1.example.com", True), "93.184.216.35": ("edge2.example.com", False)}


@pytest.fixture(autouse=True)
def fake_dns(monkeypatch):
    domains._cache.clear()
    monkeypatch.setattr(domains, "lookup", lambda ip: FAKE.get(ip, (None, False)))


def conn(remote, port=443, name="chrome.exe"):
    return {"pid": 1, "process_name": name, "proto": "tcp", "local_addr": "10.0.0.2", "local_port": 5000, "remote_addr": remote, "remote_port": port, "state": "ESTABLISHED"}


def test_groups_by_domain_flags_and_isolates_orgs(client, world):
    admin = auth_header(client, "admin@orga.com")
    dev = dev_header(register(client, enroll(client, admin)).json())
    conns = [conn("93.184.216.34"), conn("93.184.216.35", 80), conn("8.8.8.8", 4444, "x.exe"), conn("192.168.1.1")]
    assert client.post("/api/v1/agent/telemetry", headers=dev, json=batch(connections=conns)).status_code == 200

    r = client.get("/api/v1/dashboard/domains", headers=admin).json()
    by = {d["domain"]: d for d in r["domains"]}
    assert set(by) == {"example.com", "8.8.8.8"}
    assert by["example.com"]["sightings"] == 2
    assert by["example.com"]["verified"] is False  # one reverse name failed forward confirmation
    assert by["example.com"]["flags"] == ["plaintext_port"]
    assert by["8.8.8.8"]["kind"] == "ip" and by["8.8.8.8"]["flags"] == ["uncommon_port"]
    assert r["totals"]["local_addresses"] == 1

    other = client.get("/api/v1/dashboard/domains", headers=auth_header(client, "admin@orgb.com")).json()
    assert other["domains"] == []
    assert client.get("/api/v1/dashboard/domains", headers=auth_header(client, "emp@orga.com")).status_code == 403


def test_registrable_domain():
    assert domains.registrable_domain("a.b.example.com") == "example.com"
    assert domains.registrable_domain("www.example.co.in") == "example.co.in"
    assert domains.registrable_domain("localhost") == "localhost"
