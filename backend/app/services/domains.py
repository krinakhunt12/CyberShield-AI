"""Domain view of connection metadata: reverse DNS on remote IPs, grouped by registrable domain.

Reverse names are chosen by whoever controls the IP, so each one is forward-confirmed and
reported as verified/unverified. They can differ from the website name a user typed.
"""
import ipaddress
import socket
import time
import uuid
from concurrent.futures import Future, ThreadPoolExecutor, wait
from datetime import timedelta
from threading import Lock

from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from app.core import security
from app.models import Device, DeviceStatus, NetworkFlow

_TTL_SECONDS = 3600
_MAX_CACHE = 5000
_MAX_LOOKUPS = 300
_MAX_ROWS = 5000
_MAX_DOMAINS = 100
_PLAINTEXT_PORTS = {21, 23, 25, 80, 110, 143}
_COMMON_PORTS = _PLAINTEXT_PORTS | {22, 53, 123, 443, 465, 587, 853, 993, 995, 5222, 5228, 8080, 8443}
_SECOND_LEVEL = {"ac", "co", "com", "edu", "gov", "net", "org"}

_pool = ThreadPoolExecutor(max_workers=8, thread_name_prefix="rdns")
_lock = Lock()
_cache: dict[str, tuple[str | None, bool, float]] = {}
_inflight: dict[str, Future] = {}


def lookup(ip: str) -> tuple[str | None, bool]:
    """(hostname, forward_confirmed). Blocking; runs in the pool."""
    try:
        host = socket.gethostbyaddr(ip)[0].rstrip(".").lower()[:253]
    except (OSError, UnicodeError):
        return None, False
    try:
        target = ipaddress.ip_address(ip)
        verified = any(ipaddress.ip_address(r[4][0]) == target for r in socket.getaddrinfo(host, None))
    except (OSError, UnicodeError, ValueError):
        verified = False
    return host, verified


def _run(ip: str) -> None:
    host, verified = None, False
    try:
        host, verified = lookup(ip)
    finally:
        with _lock:
            if len(_cache) >= _MAX_CACHE:
                _cache.clear()
            _cache[ip] = (host, verified, time.monotonic() + _TTL_SECONDS)
            _inflight.pop(ip, None)


def resolve_many(ips: list[str], timeout: float = 1.5) -> dict[str, tuple[str | None, bool]]:
    """Wait at most `timeout`; slower lookups finish in the background and show on the next refresh."""
    now = time.monotonic()
    futures = []
    with _lock:
        for ip in ips:
            hit = _cache.get(ip)
            if hit and hit[2] > now:
                continue
            if ip not in _inflight:
                _inflight[ip] = _pool.submit(_run, ip)
            futures.append(_inflight[ip])
    if futures:
        wait(futures, timeout=timeout)
    with _lock:
        return {ip: _cache[ip][:2] for ip in ips if ip in _cache}


def registrable_domain(host: str) -> str:
    """Approximation without a public-suffix list: last two labels (three for e.g. co.in)."""
    parts = host.split(".")
    n = 3 if len(parts) > 2 and len(parts[-1]) == 2 and parts[-2] in _SECOND_LEVEL else 2
    return ".".join(parts[-n:])


def _public_ip(value: str) -> str | None:
    try:
        ip = ipaddress.ip_address(value.split("%")[0])
    except ValueError:
        return None
    ip = getattr(ip, "ipv4_mapped", None) or ip
    return str(ip) if ip.is_global and not ip.is_multicast else None


def domain_report(db: DbSession, scope: uuid.UUID | None, hours: int, lookups: bool) -> dict:
    q = (
        select(NetworkFlow.device_id, Device.hostname, NetworkFlow.remote_addr, NetworkFlow.remote_port, NetworkFlow.process_name,
               func.count(), func.min(NetworkFlow.ts), func.max(NetworkFlow.ts))
        .join(Device, Device.id == NetworkFlow.device_id)
        .where(NetworkFlow.ts >= security.utcnow() - timedelta(hours=hours), NetworkFlow.remote_addr.is_not(None),
               Device.status == DeviceStatus.active.value)
        .group_by(NetworkFlow.device_id, Device.hostname, NetworkFlow.remote_addr, NetworkFlow.remote_port, NetworkFlow.process_name)
        .order_by(func.max(NetworkFlow.ts).desc())
        .limit(_MAX_ROWS)
    )
    if scope is not None:
        q = q.where(NetworkFlow.organization_id == scope)

    rows, local = [], set()
    for row in db.execute(q):
        ip = _public_ip(row[2])
        if ip is None:
            local.add(row[2])
        else:
            rows.append((ip, row))

    ips = list(dict.fromkeys(ip for ip, _ in rows))  # most recent first
    wanted = ips[:_MAX_LOOKUPS] if lookups else []
    names = resolve_many(wanted) if wanted else {}

    groups: dict[str, dict] = {}
    for ip, (device_id, hostname, _, port, process, count, first, last) in rows:
        host, verified = names.get(ip, (None, False))
        key = registrable_domain(host) if host else ip
        g = groups.setdefault(key, {"domain": key, "kind": "domain" if host else "ip", "verified": bool(host), "ips": set(), "hosts": set(),
                                    "ports": set(), "processes": {}, "devices": {}, "sightings": 0, "first_seen": first, "last_seen": last})
        g["verified"] = g["verified"] and verified
        g["ips"].add(ip)
        if host:
            g["hosts"].add(host)
        if port is not None:
            g["ports"].add(port)
        name = process or "unattributed"
        g["processes"][name] = g["processes"].get(name, 0) + count
        g["devices"][str(device_id)] = hostname
        g["sightings"] += count
        g["first_seen"], g["last_seen"] = min(g["first_seen"], first), max(g["last_seen"], last)

    out = []
    for g in sorted(groups.values(), key=lambda g: g["sightings"], reverse=True):
        flags = []
        if g["ports"] & _PLAINTEXT_PORTS:
            flags.append("plaintext_port")
        if g["ports"] - _COMMON_PORTS:
            flags.append("uncommon_port")
        out.append({
            **g, "flags": flags,
            "ips": sorted(g["ips"]), "hosts": sorted(g["hosts"]), "ports": sorted(g["ports"]),
            "processes": [{"name": n, "sightings": c} for n, c in sorted(g["processes"].items(), key=lambda x: -x[1])],
            "devices": [{"id": i, "hostname": h} for i, h in g["devices"].items()],
            "first_seen": g["first_seen"].isoformat(), "last_seen": g["last_seen"].isoformat(),
        })
    return {
        "window_hours": hours,
        "lookups_enabled": lookups,
        "totals": {
            "domains": sum(g["kind"] == "domain" for g in out),
            "public_ips": len(ips),
            "unnamed_ips": sum(g["kind"] == "ip" for g in out),
            "local_addresses": len(local),
            "flagged": sum(bool(g["flags"]) for g in out),
        },
        "domains": out[:_MAX_DOMAINS],
    }
