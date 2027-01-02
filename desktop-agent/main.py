"""CyberShield AI endpoint agent.

  python main.py enroll --server http://localhost:8000 --token <ENROLLMENT_TOKEN>
  python main.py run            # foreground service (Ctrl+C = graceful stop)
  python main.py run --once     # one collection + send, then exit
  python main.py status
  python main.py uninstall --yes
Transparent by design: collects only the metadata listed in documentation/AGENT_DESIGN.md.
"""
import argparse
import json
import logging
import logging.handlers
import platform
import secrets
import signal
import sys
import uuid

from core import secrets as secret_store
from core.config import AGENT_VERSION, AgentConfig, home_dir, validate_server_url


def setup_logging() -> None:
    fmt = logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s")
    fh = logging.handlers.RotatingFileHandler(home_dir() / "agent.log", maxBytes=1_000_000, backupCount=3)
    sh = logging.StreamHandler()
    for h in (fh, sh):
        h.setFormatter(fmt)
    logging.basicConfig(level=logging.INFO, handlers=[fh, sh])
    logging.getLogger("httpx").setLevel(logging.WARNING)  # request URLs only; never headers/bodies


def cmd_enroll(a) -> int:
    from services.api_client import ApiClient

    server = validate_server_url(a.server)
    uid = f"{uuid.uuid4().hex}"
    host = ("SYNTHETIC-" if a.synthetic else "") + platform.node()
    client = ApiClient(server)
    info = client.register(a.token, uid, host, f"{platform.system()} {platform.release()} ({platform.version()})"[:200], a.synthetic)
    secret_store.save_secret(info["device_secret"])
    AgentConfig(server_url=server, device_id=info["device_id"], device_uid=uid, telemetry_interval=info["telemetry_interval_seconds"],
                heartbeat_interval=info["heartbeat_interval_seconds"], synthetic=a.synthetic).save()
    print(f"Enrolled as {host} (device id {info['device_id']}). Start it with: python main.py run")
    return 0


def cmd_run(a) -> int:
    from services.agent import Agent
    from services.api_client import ApiClient
    from storage.queue import EventQueue

    setup_logging()
    cfg = AgentConfig.load()
    client = ApiClient(cfg.server_url, cfg.device_id, secret_store.load_secret())
    queue = EventQueue(max_batches=cfg.queue_max_batches)
    agent = Agent(cfg, client, queue)
    if a.once:
        agent.poll_usb()
        agent.tick()
        agent.inventory_if_due()
        agent.write_state()
        print(json.dumps({"connected": agent.connected, "queued": queue.size(), "error": agent.last_error}))
        return 0 if agent.connected else 1
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: agent.stop.set())
    agent.run()
    return 0


def cmd_status(_a) -> int:
    p = home_dir() / "state.json"
    if not p.exists():
        print("No state yet. Enroll and run the agent first.")
        return 1
    print(p.read_text())
    return 0


def cmd_uninstall(a) -> int:
    if not a.yes:
        print("This removes local credentials, config and queue. Re-run with --yes. Also revoke the device in the dashboard.")
        return 1
    import shutil

    secret_store.delete_secret()
    shutil.rmtree(home_dir(), ignore_errors=True)
    print("Local agent data removed. Revoke the device in the CyberShield dashboard to invalidate its server-side credential.")
    return 0


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="cybershield-agent", description=f"CyberShield AI agent {AGENT_VERSION}")
    sub = p.add_subparsers(dest="cmd", required=True)
    e = sub.add_parser("enroll")
    e.add_argument("--server", required=True)
    e.add_argument("--token", required=True)
    e.add_argument("--synthetic", action="store_true", help="label this device as synthetic/demo")
    r = sub.add_parser("run")
    r.add_argument("--once", action="store_true")
    sub.add_parser("status")
    u = sub.add_parser("uninstall")
    u.add_argument("--yes", action="store_true")
    a = p.parse_args(argv)
    try:
        return {"enroll": cmd_enroll, "run": cmd_run, "status": cmd_status, "uninstall": cmd_uninstall}[a.cmd](a)
    except (RuntimeError, ValueError, FileNotFoundError) as ex:
        print(f"error: {ex}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
