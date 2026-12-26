"""Running-process METADATA only. Never collects command lines (may hold secrets), environment, memory or file contents."""
from datetime import datetime, timezone

import psutil

_NCPU = psutil.cpu_count() or 1


def collect_processes(limit: int = 300) -> list[dict]:
    out: list[dict] = []
    for p in psutil.process_iter(["pid", "ppid", "name", "exe", "memory_percent", "create_time"]):
        try:
            info = p.info
            if not info.get("name"):
                continue
            cpu = p.cpu_percent(None) / _NCPU  # first call per process is 0.0 (priming); later calls are real
            started = info.get("create_time")
            out.append({
                "pid": int(info["pid"]),
                "ppid": info.get("ppid"),
                "name": str(info["name"])[:260],
                "exe_path": (info.get("exe") or None) and str(info["exe"])[:520],
                "cpu_percent": round(min(max(cpu, 0.0), 100.0), 1),
                "memory_percent": round(min(max(info.get("memory_percent") or 0.0, 0.0), 100.0), 2),
                "started_at": datetime.fromtimestamp(started, timezone.utc).isoformat() if started else None,
            })
        except (psutil.NoSuchProcess, psutil.ZombieProcess, psutil.AccessDenied):
            continue
    out.sort(key=lambda d: (d["cpu_percent"], d["memory_percent"]), reverse=True)
    return out[:limit]
