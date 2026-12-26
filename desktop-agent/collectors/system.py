"""CPU / RAM / disk / network-counter metrics (psutil)."""
import os

import psutil


def collect_metrics() -> dict:
    root = os.environ.get("SystemDrive", "C:") + "\\" if os.name == "nt" else "/"
    net = psutil.net_io_counters()
    return {
        "cpu_percent": round(psutil.cpu_percent(interval=None), 1),
        "ram_percent": round(psutil.virtual_memory().percent, 1),
        "disk_percent": round(psutil.disk_usage(root).percent, 1),
        "net_bytes_sent": int(net.bytes_sent),
        "net_bytes_recv": int(net.bytes_recv),
    }
