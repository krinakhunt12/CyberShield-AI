"""Network view built from the latest connection snapshot of each active device (metadata only)."""
import ipaddress
import uuid
from collections import Counter

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session as DbSession

from app.api.deps import org_scope, require_permission
from app.database.session import get_db
from app.models import Device, DeviceStatus, NetworkFlow, User
from app.schemas.common import PageParams

router = APIRouter(prefix="/network", tags=["network"])


def _latest(actor: User):
    """SELECT of (NetworkFlow, hostname) restricted to each device's newest snapshot."""
    newest = select(NetworkFlow.device_id, func.max(NetworkFlow.ts).label("ts")).group_by(NetworkFlow.device_id).subquery()
    stmt = (
        select(NetworkFlow, Device.hostname)
        .join(newest, (newest.c.device_id == NetworkFlow.device_id) & (newest.c.ts == NetworkFlow.ts))
        .join(Device, Device.id == NetworkFlow.device_id)
        .where(Device.status == DeviceStatus.active.value)
    )
    scope = org_scope(actor)
    return stmt if scope is None else stmt.where(NetworkFlow.organization_id == scope)


def _loopback(address: str) -> bool:
    try:
        return ipaddress.ip_address(address.split("%")[0]).is_loopback
    except ValueError:
        return False


def _top(counter: Counter, n: int = 8) -> list[dict]:
    return [{"name": str(k), "count": v} for k, v in counter.most_common(n)]


@router.get("/overview")
def overview(actor: User = Depends(require_permission("devices:read")), db: DbSession = Depends(get_db)):
    rows = db.execute(_latest(actor)).all()
    states, processes, ports, remotes = Counter(), Counter(), Counter(), Counter()
    listening: dict[tuple, dict] = {}
    for c, host in rows:
        states[c.state or "NONE"] += 1
        processes[c.process_name or "unattributed"] += 1
        if c.remote_addr and not _loopback(c.remote_addr):
            ports[c.remote_port] += 1
            remotes[c.remote_addr] += 1
        if c.state == "LISTEN":
            listening[(c.device_id, c.proto, c.local_port, c.local_addr)] = {
                "device_id": str(c.device_id), "hostname": host, "proto": c.proto, "port": c.local_port,
                "address": c.local_addr, "process": c.process_name, "exposed": not _loopback(c.local_addr),
            }
    return {
        "devices_reporting": len({c.device_id for c, _ in rows}),
        "last_snapshot": max((c.ts for c, _ in rows), default=None),
        "total": len(rows),
        "established": states.get("ESTABLISHED", 0),
        "listening_total": len(listening),
        "exposed": sum(v["exposed"] for v in listening.values()),
        "remote_hosts": len(remotes),
        "by_state": _top(states),
        "by_process": _top(processes),
        "by_remote_port": _top(ports),
        "by_remote_host": _top(remotes),
        "listening": sorted(listening.values(), key=lambda v: (not v["exposed"], v["port"]))[:200],
    }


@router.get("/connections")
def connections(
    q: str | None = Query(None, max_length=100), state: str | None = Query(None, max_length=24),
    proto: str | None = Query(None, pattern="^(tcp|udp)$"), device_id: uuid.UUID | None = None,
    page: int = 1, page_size: int = 25,
    actor: User = Depends(require_permission("devices:read")), db: DbSession = Depends(get_db),
):
    p = PageParams(page, page_size)
    stmt = _latest(actor)
    if state:
        stmt = stmt.where(NetworkFlow.state == state)
    if proto:
        stmt = stmt.where(NetworkFlow.proto == proto)
    if device_id:
        stmt = stmt.where(NetworkFlow.device_id == device_id)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(*(func.lower(col).like(like) for col in (NetworkFlow.process_name, NetworkFlow.remote_addr, NetworkFlow.local_addr, Device.hostname))))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.execute(stmt.order_by(Device.hostname, NetworkFlow.process_name, NetworkFlow.local_port, NetworkFlow.id).offset(p.offset).limit(p.page_size)).all()
    items = [{
        "id": str(c.id), "device_id": str(c.device_id), "hostname": host, "ts": c.ts, "pid": c.pid, "process_name": c.process_name,
        "proto": c.proto, "local_addr": c.local_addr, "local_port": c.local_port, "remote_addr": c.remote_addr,
        "remote_port": c.remote_port, "state": c.state,
    } for c, host in rows]
    return {"items": items, "total": total, "page": p.page, "page_size": p.page_size}
