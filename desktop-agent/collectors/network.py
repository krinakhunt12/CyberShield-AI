"""Network connection METADATA (addresses, ports, state, owning process). No packet payloads."""
import psutil


def collect_connections(limit: int = 500) -> list[dict]:
    names: dict[int, str] = {}
    out: list[dict] = []
    try:
        conns = psutil.net_connections(kind="inet")
    except (psutil.AccessDenied, OSError):
        return []  # needs elevated rights on some systems; degrade gracefully
    for c in conns:
        if not c.laddr:
            continue
        pid = c.pid
        if pid and pid not in names:
            try:
                names[pid] = psutil.Process(pid).name()[:260]
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                names[pid] = ""
        out.append({
            "pid": pid,
            "process_name": (names.get(pid) or None) if pid else None,
            "proto": "tcp" if c.type == 1 else "udp",
            "local_addr": c.laddr.ip[:64],
            "local_port": int(c.laddr.port),
            "remote_addr": c.raddr.ip[:64] if c.raddr else None,
            "remote_port": int(c.raddr.port) if c.raddr else None,
            "state": (c.status or "")[:24],
        })
        if len(out) >= limit:
            break
    return out


def local_ip() -> str | None:
    """Best-effort primary IPv4 (no packets are sent by a UDP connect)."""
    import socket

    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 9))  # TEST-NET-1, never routed
            return s.getsockname()[0]
    except OSError:
        return None
