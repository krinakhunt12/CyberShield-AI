"""USB removable-storage monitor (Windows). Detects connect/disconnect by polling PnP state via PowerShell.

Scope: USB mass-storage disks (the data-leakage relevant class). Built-in USB parts (webcam, Bluetooth, keyboard
receivers) are deliberately ignored to avoid alert floods. UASP drives enumerated under SCSI may not be seen.
"""
import json
import platform
import re
import subprocess
from datetime import datetime, timezone

_PS = (
    "Get-PnpDevice -PresentOnly -Class DiskDrive -ErrorAction SilentlyContinue | "
    "Where-Object { $_.InstanceId -like 'USBSTOR\\*' } | ForEach-Object { "
    "$p = (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName 'DEVPKEY_Device_Parent' -ErrorAction SilentlyContinue).Data; "
    "[pscustomobject]@{ Name = $_.FriendlyName; Parent = $p } } | ConvertTo-Json -Compress"
)
_PARENT = re.compile(r"^USB\\VID_([0-9A-Fa-f]{4})&PID_([0-9A-Fa-f]{4})\\(.+)$")


def parse_devices(raw: str) -> dict[tuple[str, str, str], str]:
    """Parse PowerShell JSON into {(vid, pid, serial): name}. Pure function (unit-tested)."""
    raw = raw.strip()
    if not raw:
        return {}
    data = json.loads(raw)
    if isinstance(data, dict):
        data = [data]
    found: dict[tuple[str, str, str], str] = {}
    for d in data:
        m = _PARENT.match(str(d.get("Parent") or ""))
        if not m:
            continue
        vid, pid, serial = m.group(1).upper(), m.group(2).upper(), m.group(3)
        if "&" in serial:  # Windows-generated pseudo serial: the device has no real serial number
            serial = ""
        found[(vid, pid, serial[:80])] = str(d.get("Name") or "USB storage")[:200]
    return found


def diff(prev: dict, cur: dict) -> list[dict]:
    now = datetime.now(timezone.utc).isoformat()
    events = []
    for (vid, pid, serial), name in cur.items():
        if (vid, pid, serial) not in prev:
            events.append({"event": "connected", "vendor_id": vid, "product_id": pid, "serial": serial, "name": name, "timestamp": now})
    for (vid, pid, serial), name in prev.items():
        if (vid, pid, serial) not in cur:
            events.append({"event": "disconnected", "vendor_id": vid, "product_id": pid, "serial": serial, "name": name, "timestamp": now})
    return events


class UsbMonitor:
    def __init__(self) -> None:
        self.state: dict | None = None  # None until the first successful poll
        self.supported = platform.system() == "Windows"

    def _read(self) -> dict:
        r = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", _PS], capture_output=True, text=True, timeout=25)
        if r.returncode != 0:
            raise RuntimeError("USB query failed")
        return parse_devices(r.stdout)

    def poll(self) -> list[dict]:
        """Returns new events. The first poll reports devices already attached as 'connected'."""
        if not self.supported:
            return []
        cur = self._read()
        events = diff(self.state or {}, cur)
        self.state = cur
        return events
