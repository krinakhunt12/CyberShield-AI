"""SYNTHETIC demo scenario. Registers a device labelled SYNTHETIC and sends harmless, invented telemetry that
trips the detection rules (unapproved USB, executable in a temp folder, connection fan-out, sustained CPU).
Nothing here is real monitoring data; the dashboard shows a SYNTHETIC badge for this device and its alerts.

  python scripts/synthetic_scenario.py --server http://localhost:8000 --token <ENROLLMENT_TOKEN>
(Run with the desktop-agent venv: it only needs httpx.)
"""
import argparse
import random
import time
import uuid
from datetime import datetime, timezone

import httpx


def now():
    return datetime.now(timezone.utc).isoformat()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--server", default="http://localhost:8000")
    ap.add_argument("--token", required=True)
    ap.add_argument("--host", default="SYNTHETIC-FIN-WS-07")
    a = ap.parse_args()
    api = httpx.Client(base_url=a.server.rstrip("/") + "/api/v1", timeout=15)

    r = api.post("/agent/register", json={"enrollment_token": a.token, "device_uid": uuid.uuid4().hex, "hostname": a.host,
                                         "os_info": "SYNTHETIC Windows 11 (demo data)", "agent_version": "synthetic-1", "synthetic": True})
    r.raise_for_status()
    reg = r.json()
    api.headers["Authorization"] = f"Device {reg['device_id']}.{reg['device_secret']}"
    print("registered synthetic device", reg["device_id"])

    def send(**parts):
        resp = api.post("/agent/telemetry", json={"batch_id": uuid.uuid4().hex, "collected_at": now(), **parts})
        resp.raise_for_status()
        return resp.json()

    metrics = lambda cpu: {"cpu_percent": cpu, "ram_percent": random.uniform(35, 60), "disk_percent": 61.0,
                           "net_bytes_sent": random.randint(10**6, 10**7), "net_bytes_recv": random.randint(10**6, 10**8)}
    procs = [
        {"pid": 4, "ppid": 0, "name": "System", "cpu_percent": 0.4, "memory_percent": 0.1},
        {"pid": 1204, "ppid": 4, "name": "chrome.exe", "exe_path": "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "cpu_percent": 6.0, "memory_percent": 3.2},
        {"pid": 5521, "ppid": 1204, "name": "invoice_viewer.exe", "exe_path": "C:\\Users\\demo\\AppData\\Local\\Temp\\invoice_viewer.exe", "cpu_percent": 31.0, "memory_percent": 1.1},
    ]
    conns = [{"pid": 5521, "process_name": "invoice_viewer.exe", "proto": "tcp", "local_addr": "10.0.0.15", "local_port": 50000 + i,
              "remote_addr": f"203.0.113.{i + 1}", "remote_port": 1024 + i * 7, "state": "SYN_SENT"} for i in range(48)]
    usb = {"event": "connected", "vendor_id": "0951", "product_id": "1666", "serial": "SYN-0001", "name": "SYNTHETIC USB stick", "timestamp": now()}

    print(send(metrics=metrics(20), processes=procs, connections=conns))
    for cpu in (97, 98, 99):  # three consecutive hot samples
        print(send(metrics=metrics(cpu)))
        time.sleep(0.3)
    print(send(usb_events=[usb]))
    print("done. Open the dashboard: alerts for this device are labelled SYNTHETIC.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
