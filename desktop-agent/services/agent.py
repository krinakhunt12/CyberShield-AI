"""Agent runtime: schedule collectors, queue batches durably, send with retry/backoff, expose status."""
import json
import logging
import platform
import random
import threading
import time
import uuid
from datetime import datetime, timezone

import psutil

from collectors.inventory import collect_inventory
from collectors.network import collect_connections, local_ip
from collectors.processes import collect_processes
from collectors.system import collect_metrics
from core.config import AGENT_VERSION, AgentConfig, home_dir
from monitors.usb import UsbMonitor
from services.api_client import ApiClient, SendResult
from storage.queue import EventQueue

log = logging.getLogger("agent")


class Agent:
    def __init__(self, cfg: AgentConfig, client: ApiClient, queue: EventQueue, usb: UsbMonitor | None = None, clock=time.monotonic):
        self.cfg, self.client, self.queue, self.clock = cfg, client, queue, clock
        self.usb = usb if usb is not None else UsbMonitor()
        self.stop = threading.Event()
        psutil.cpu_percent(None)  # prime: the first reading is meaningless
        now = clock()
        self.due = {"metrics": now, "processes": now, "network": now, "heartbeat": now + cfg.heartbeat_interval}
        self.fails = 0
        self.next_send = now
        self.next_inventory = now
        self.connected = False
        self.revoked = False
        self.last_sync: str | None = None
        self.last_error: str | None = None
        self.recent: list[str] = []

    # ----------------------------------------------------------------- collection
    def _batch(self, **parts) -> dict:
        return {"batch_id": uuid.uuid4().hex, "collected_at": datetime.now(timezone.utc).isoformat(), "ip_address": local_ip(), **parts}

    def collect_due(self) -> None:
        now, cfg = self.clock(), self.cfg
        parts: dict = {}
        mods = cfg.enabled_modules
        try:
            if "metrics" in mods and now >= self.due["metrics"]:
                parts["metrics"] = collect_metrics()
                self.due["metrics"] = now + cfg.telemetry_interval
            if "processes" in mods and now >= self.due["processes"]:
                parts["processes"] = collect_processes(cfg.max_processes)
                self.due["processes"] = now + cfg.process_interval
            if "network" in mods and now >= self.due["network"]:
                parts["connections"] = collect_connections(cfg.max_connections)
                self.due["network"] = now + cfg.connection_interval
        except Exception:
            log.exception("collector failure (continuing)")
        if parts:
            self.queue.put(self._batch(**parts), priority=0)

    def poll_usb(self) -> None:
        try:
            events = self.usb.poll()
        except Exception as e:
            log.warning("USB poll failed: %s", type(e).__name__)
            return
        if events:
            log.info("USB events: %s", [(e["event"], e["vendor_id"], e["product_id"]) for e in events])
            self.recent = (self.recent + [f"USB {e['event']} {e['vendor_id']}:{e['product_id']}" for e in events])[-5:]
            self.queue.put(self._batch(usb_events=events), priority=1)

    # -------------------------------------------------------------------- sending
    def flush(self, max_batches: int = 20) -> None:
        if self.revoked or self.clock() < self.next_send:
            return
        for qid, payload in self.queue.peek(max_batches):
            res = self.client.send_batch(payload)
            if res == SendResult.OK:
                self.queue.delete([qid])
                self.fails, self.connected = 0, True
                self.last_sync, self.last_error = datetime.now(timezone.utc).isoformat(), None
            elif res == SendResult.DROP:
                log.error("server rejected a batch as invalid; dropping it")
                self.queue.delete([qid])
            elif res == SendResult.UNAUTHORIZED:
                self.revoked, self.connected = True, False
                self.last_error = "Server rejected this device's credentials (revoked?). Telemetry paused."
                log.error(self.last_error)
                return
            else:
                self.fails += 1
                self.connected = False
                self.last_error = "Server unreachable; events are queued locally"
                delay = min(300, 2 ** min(self.fails, 8)) * (0.5 + random.random() / 2)  # exponential backoff + jitter
                self.next_send = self.clock() + delay
                log.warning("send failed (%s); retry in %.0fs; queued=%s", res, delay, self.queue.size())
                return

    def heartbeat_if_due(self) -> None:
        if self.revoked or self.clock() < self.due["heartbeat"]:
            return
        self.due["heartbeat"] = self.clock() + self.cfg.heartbeat_interval
        if self.queue.size() == 0 and self.client.heartbeat() == SendResult.UNAUTHORIZED:
            self.revoked = True

    # ------------------------------------------------------------------ inventory
    def inventory_if_due(self) -> None:
        """Current state rather than an event, so it is not queued: a failure is simply retried later."""
        if self.revoked or self.cfg.inventory_interval <= 0 or self.clock() < self.next_inventory:
            return
        try:
            res = self.client.send_inventory(collect_inventory())
        except Exception:
            log.exception("inventory failure (continuing)")
            res = SendResult.RETRY
        if res == SendResult.UNAUTHORIZED:
            self.revoked = True
        elif res != SendResult.OK:
            log.warning("inventory not accepted (%s); will retry", res)
        self.next_inventory = self.clock() + (self.cfg.inventory_interval if res == SendResult.OK else 300)

    # ---------------------------------------------------------------------- state
    def write_state(self) -> None:
        state = {
            "agent_version": AGENT_VERSION, "device_id": self.cfg.device_id, "server": self.cfg.server_url,
            "connected": self.connected, "revoked": self.revoked, "last_sync": self.last_sync, "last_error": self.last_error,
            "queued_batches": self.queue.size(), "active_modules": self.cfg.enabled_modules, "recent_events": self.recent,
            "updated_at": datetime.now(timezone.utc).isoformat(), "hostname": platform.node(),
        }
        (home_dir() / "state.json").write_text(json.dumps(state, indent=2))

    def tick(self) -> None:
        self.collect_due()
        self.flush()
        self.heartbeat_if_due()
        self.write_state()

    def run(self) -> None:
        usb_thread = None
        if "usb" in self.cfg.enabled_modules and self.usb.supported:
            def loop():
                while not self.stop.is_set():
                    self.poll_usb()
                    self.stop.wait(self.cfg.usb_poll_interval)
            usb_thread = threading.Thread(target=loop, name="usb-monitor", daemon=True)
            usb_thread.start()
        log.info("agent running (device %s) -> %s", self.cfg.device_id, self.cfg.server_url)
        while not self.stop.is_set():
            self.tick()
            self.inventory_if_due()
            self.stop.wait(1.0)
        log.info("shutting down: final flush")
        self.next_send = 0
        self.flush(50)
        self.write_state()
