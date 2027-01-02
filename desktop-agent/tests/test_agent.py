import json
import platform

import httpx
import pytest

from collectors.network import collect_connections
from collectors.processes import collect_processes
from collectors.system import collect_metrics
from core import secrets as secret_store
from core.config import AgentConfig, validate_server_url
from monitors import usb
from services.agent import Agent
from services.api_client import ApiClient, SendResult
from storage.queue import EventQueue


@pytest.fixture(autouse=True)
def home(tmp_path, monkeypatch):
    monkeypatch.setenv("CYBERSHIELD_AGENT_HOME", str(tmp_path))
    return tmp_path


def client_with(handler):
    return ApiClient("http://localhost:8000", "dev-id", "secret", transport=httpx.MockTransport(handler))


# ------------------------------------------------------------------ config & secrets
def test_server_url_validation():
    assert validate_server_url("http://localhost:8000/") == "http://localhost:8000"
    assert validate_server_url("https://soc.example.com") == "https://soc.example.com"
    for bad in ("http://soc.example.com", "ftp://x", "localhost:8000", ""):
        with pytest.raises(ValueError):
            validate_server_url(bad)


def test_config_roundtrip_and_secret_not_in_config(home):
    AgentConfig(server_url="http://localhost:8000", device_id="d1", device_uid="u1").save()
    secret_store.save_secret("super-secret-value")
    assert "super-secret-value" not in (home / "config.json").read_text()
    assert "super-secret-value".encode() not in (home / "secret.bin").read_bytes() or platform.system() != "Windows"
    assert secret_store.load_secret() == "super-secret-value"
    assert AgentConfig.load().device_id == "d1"


def test_unenrolled_agent_gives_clear_error():
    with pytest.raises(FileNotFoundError):
        AgentConfig.load()


# ------------------------------------------------------------------ collectors (live psutil)
def test_metrics_shape():
    m = collect_metrics()
    assert set(m) == {"cpu_percent", "ram_percent", "disk_percent", "net_bytes_sent", "net_bytes_recv"}
    assert all(0 <= m[k] <= 100 for k in ("cpu_percent", "ram_percent", "disk_percent"))


def test_process_collection_is_metadata_only():
    procs = collect_processes(50)
    assert 0 < len(procs) <= 50
    allowed = {"pid", "ppid", "name", "exe_path", "cpu_percent", "memory_percent", "started_at"}
    assert all(set(p) == allowed for p in procs)  # no cmdline, env, username, memory contents
    assert all(0 <= p["cpu_percent"] <= 100 for p in procs)


def test_connection_collection_shape():
    conns = collect_connections(100)
    assert len(conns) <= 100
    for c in conns:
        assert set(c) == {"pid", "process_name", "proto", "local_addr", "local_port", "remote_addr", "remote_port", "state"}
        assert c["proto"] in ("tcp", "udp") and 0 <= c["local_port"] <= 65535


# ------------------------------------------------------------------ USB
SAMPLE = json.dumps([{"Name": "Kingston DataTraveler 3.0", "Parent": "USB\\VID_0951&PID_1666\\001CC0EC34A2E1B0B7B30B0F"}])


def test_usb_parse_single_list_and_pseudo_serial():
    d = usb.parse_devices(SAMPLE)
    assert d == {("0951", "1666", "001CC0EC34A2E1B0B7B30B0F"): "Kingston DataTraveler 3.0"}
    single = json.dumps({"Name": "Generic", "Parent": "USB\\VID_abcd&PID_0001\\6&2f3&0&2"})
    assert list(usb.parse_devices(single)) == [("ABCD", "0001", "")]  # Windows-made serial ignored
    assert usb.parse_devices("") == {} and usb.parse_devices(json.dumps([{"Name": "x", "Parent": "PCI\\whatever"}])) == {}


def test_usb_diff_connect_and_disconnect():
    cur = usb.parse_devices(SAMPLE)
    ev = usb.diff({}, cur)
    assert [e["event"] for e in ev] == ["connected"] and ev[0]["vendor_id"] == "0951"
    assert [e["event"] for e in usb.diff(cur, {})] == ["disconnected"]
    assert usb.diff(cur, cur) == []


def test_usb_monitor_first_poll_reports_present_devices(monkeypatch):
    m = usb.UsbMonitor()
    m.supported = True
    monkeypatch.setattr(m, "_read", lambda: usb.parse_devices(SAMPLE))
    assert len(m.poll()) == 1 and m.poll() == []


@pytest.mark.skipif(platform.system() != "Windows", reason="PowerShell PnP query is Windows-only")
def test_usb_powershell_query_runs_without_error():
    assert isinstance(usb.UsbMonitor()._read(), dict)


# ------------------------------------------------------------------ queue
def test_queue_persistent_and_bounded(tmp_path):
    q = EventQueue(tmp_path / "q.db", max_batches=5)
    for i in range(4):
        q.put({"i": i}, priority=0)
    q.put({"usb": True}, priority=1)
    q.put({"i": 99}, priority=0)  # overflow: oldest low-priority dropped, USB kept
    bodies = [b for _, b in q.peek(10)]
    assert len(bodies) == 5 and {"usb": True} in bodies and {"i": 0} not in bodies
    q.close()
    again = EventQueue(tmp_path / "q.db", max_batches=5)
    assert again.size() == 5  # survives restart


# ------------------------------------------------------------------ api client classification
@pytest.mark.parametrize("status,expected", [(200, SendResult.OK), (401, SendResult.UNAUTHORIZED), (403, SendResult.UNAUTHORIZED),
                                             (422, SendResult.DROP), (413, SendResult.DROP), (429, SendResult.RETRY), (503, SendResult.RETRY)])
def test_send_result_classification(status, expected):
    c = client_with(lambda req: httpx.Response(status, json={}))
    assert c.send_batch({"batch_id": "x"}) == expected


def test_network_error_is_retry():
    def boom(req):
        raise httpx.ConnectError("down")

    assert client_with(boom).send_batch({}) == SendResult.RETRY


def test_requests_carry_device_credential_only():
    seen = {}

    def h(req):
        seen["auth"] = req.headers["authorization"]
        return httpx.Response(200, json={})

    client_with(h).heartbeat()
    assert seen["auth"] == "Device dev-id.secret"


def test_register_flow_and_error_message():
    ok = ApiClient("http://localhost:8000", transport=httpx.MockTransport(lambda r: httpx.Response(201, json={"device_id": "d", "device_secret": "s"})))
    assert ok.register("t" * 30, "uid12345", "PC", "Win")["device_id"] == "d"
    bad = ApiClient("http://localhost:8000", transport=httpx.MockTransport(lambda r: httpx.Response(401, json={"error": {"message": "Enrollment token is invalid"}})))
    with pytest.raises(RuntimeError, match="invalid"):
        bad.register("t" * 30, "uid12345", "PC", "Win")


# ------------------------------------------------------------------ agent behaviour
class FakeUsb:
    supported = False

    def poll(self):
        return []


class Clock:
    t = 0.0

    def __call__(self):
        return self.t


def make_agent(tmp_path, handler, clock=None):
    cfg = AgentConfig(server_url="http://localhost:8000", device_id="d", device_uid="u", enabled_modules=["metrics"])
    return Agent(cfg, client_with(handler), EventQueue(tmp_path / "q.db"), FakeUsb(), clock or Clock())


def test_offline_queue_retry_with_backoff_then_recovery(tmp_path):
    state = {"up": False, "calls": 0}

    def handler(req):
        state["calls"] += 1
        return httpx.Response(200, json={"accepted": True}) if state["up"] else httpx.Response(503)

    clock = Clock()
    a = make_agent(tmp_path, handler, clock)
    a.tick()
    assert a.queue.size() == 1 and a.connected is False and state["calls"] == 1
    calls = state["calls"]
    a.tick()  # still inside the backoff window -> no hammering
    assert state["calls"] == calls
    state["up"] = True
    clock.t += 400  # past the max backoff
    a.tick()
    assert a.connected is True and a.queue.size() == 0 and a.last_sync  # old + new batch both delivered


def test_revoked_device_stops_sending(tmp_path):
    n = {"c": 0}

    def handler(req):
        n["c"] += 1
        return httpx.Response(401, json={})

    clock = Clock()
    a = make_agent(tmp_path, handler, clock)
    a.tick()
    assert a.revoked and "revoked" in (a.last_error or "").lower()
    c = n["c"]
    clock.t += 100
    a.tick()
    assert n["c"] == c  # no further requests


def test_poison_batch_is_dropped_not_retried_forever(tmp_path):
    a = make_agent(tmp_path, lambda r: httpx.Response(422, json={}))
    a.tick()
    assert a.queue.size() == 0 and not a.revoked


def test_graceful_shutdown_flushes_queue(tmp_path):
    a = make_agent(tmp_path, lambda r: httpx.Response(200, json={}))
    a.queue.put({"batch_id": "abc12345", "collected_at": "2026-01-01T00:00:00+00:00"})
    a.stop.set()
    a.run()
    assert a.queue.size() == 0
    assert json.loads((tmp_path / "state.json").read_text())["queued_batches"] == 0


def test_usb_event_becomes_priority_batch(tmp_path):
    class U:
        supported = True

        def poll(self):
            return [{"event": "connected", "vendor_id": "0951", "product_id": "1666", "serial": "A", "name": "x", "timestamp": "2026-01-01T00:00:00+00:00"}]

    cfg = AgentConfig(server_url="http://localhost:8000", device_id="d", device_uid="u", enabled_modules=["usb"])
    a = Agent(cfg, client_with(lambda r: httpx.Response(503)), EventQueue(tmp_path / "q.db"), U(), Clock())
    a.poll_usb()
    (_, body), = a.queue.peek(1)
    assert body["usb_events"][0]["vendor_id"] == "0951"
    assert a.recent and "USB connected" in a.recent[0]


# ------------------------------------------------------------------ inventory
def test_inventory_shape_matches_server_contract():
    from collectors.inventory import collect_inventory

    inv = collect_inventory()
    assert set(inv) == {"os", "hardware", "disks", "adapters", "users", "security", "software"}
    assert inv["hardware"]["ram_total_bytes"] > 0
    assert len(inv["software"]) <= 800
    assert all(set(s) == {"name", "version", "publisher"} for s in inv["software"])
    assert all(v in (True, False, None) for v in inv["security"].values())


def test_inventory_sent_once_per_interval_and_retried_after_failure():
    seen, status = [], [500]

    def handler(request):
        seen.append(request.url.path)
        return httpx.Response(status[0], json={})

    now = [0.0]
    agent = Agent(AgentConfig(server_url="http://localhost:8000", device_id="d", device_uid="u"), client_with(handler), EventQueue(), clock=lambda: now[0])
    agent.inventory_if_due()
    agent.inventory_if_due()
    assert len(seen) == 1
    status[0], now[0] = 200, 301
    agent.inventory_if_due()
    now[0] = 302
    agent.inventory_if_due()
    assert seen == ["/api/v1/agent/inventory"] * 2
