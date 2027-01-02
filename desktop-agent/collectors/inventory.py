"""Hardware, OS, storage, adapter, sign-in, security-setting and installed-software inventory.

Read-only: psutil plus a few registry values. Never reads files, command lines, keystrokes or browser data.
Anything that cannot be read is left empty / None rather than guessed.
"""
import os
import platform
import socket
from datetime import datetime, timezone

import psutil

try:
    import winreg
except ImportError:  # non-Windows: registry-based fields stay empty
    winreg = None  # type: ignore[assignment]

_UNINSTALL = (
    r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
    r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
)
_FIREWALL = r"SYSTEM\CurrentControlSet\Services\SharedAccess\Parameters\FirewallPolicy"


def _reg(path: str, name: str, hive=None):
    if winreg is None:
        return None
    try:
        with winreg.OpenKey(hive or winreg.HKEY_LOCAL_MACHINE, path, 0, winreg.KEY_READ | winreg.KEY_WOW64_64KEY) as key:
            return winreg.QueryValueEx(key, name)[0]
    except OSError:
        return None


def _iso(ts: float | None) -> str | None:
    return datetime.fromtimestamp(ts, timezone.utc).isoformat() if ts else None


def _os_info() -> dict:
    cv = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion"
    name = _reg(cv, "ProductName") or f"{platform.system()} {platform.release()}"
    build = str(_reg(cv, "CurrentBuildNumber") or platform.version())
    if build.isdigit() and int(build) >= 22000:  # Windows 11 still reports "Windows 10" in ProductName
        name = name.replace("Windows 10", "Windows 11")
    return {
        "name": str(name)[:200], "version": str(_reg(cv, "DisplayVersion") or platform.release())[:64], "build": build[:64],
        "architecture": platform.machine()[:32], "boot_time": _iso(psutil.boot_time()),
    }


def _hardware() -> dict:
    bios = r"HARDWARE\DESCRIPTION\System\BIOS"
    freq = psutil.cpu_freq()
    battery = psutil.sensors_battery() if hasattr(psutil, "sensors_battery") else None
    cpu = _reg(r"HARDWARE\DESCRIPTION\System\CentralProcessor\0", "ProcessorNameString") or platform.processor()
    return {
        "manufacturer": str(_reg(bios, "SystemManufacturer") or "")[:200],
        "model": str(_reg(bios, "SystemProductName") or "")[:200],
        "bios_version": str(_reg(bios, "BIOSVersion") or "")[:200],
        "cpu_model": str(cpu or "").strip()[:200],
        "cpu_cores": psutil.cpu_count(logical=False),
        "cpu_threads": psutil.cpu_count(),
        "cpu_mhz": int(freq.max or freq.current) if freq else None,
        "ram_total_bytes": int(psutil.virtual_memory().total),
        "swap_total_bytes": int(psutil.swap_memory().total),
        "battery_percent": round(min(max(battery.percent, 0.0), 100.0), 1) if battery else None,
        "on_ac_power": battery.power_plugged if battery else None,
    }


def _disks() -> list[dict]:
    out = []
    for part in psutil.disk_partitions(all=False):
        try:
            usage = psutil.disk_usage(part.mountpoint)
        except (OSError, SystemError):  # empty card reader, locked volume
            continue
        out.append({"mount": part.mountpoint[:120], "filesystem": part.fstype[:32], "total_bytes": int(usage.total),
                    "used_bytes": int(usage.used), "removable": "removable" in part.opts})
    return out[:64]


def _adapters() -> list[dict]:
    stats = psutil.net_if_stats()
    out = []
    for name, addresses in psutil.net_if_addrs().items():
        stat = stats.get(name)
        ips = [a.address.split("%")[0][:64] for a in addresses if a.family in (socket.AF_INET, socket.AF_INET6)]
        mac = next((a.address for a in addresses if a.family == psutil.AF_LINK), "")
        out.append({"name": name[:120], "up": bool(stat and stat.isup), "speed_mbps": max(0, stat.speed) if stat else 0,
                    "mac": mac[:32], "addresses": ips[:16]})
    return sorted(out, key=lambda a: not a["up"])[:64]


def _users() -> list[dict]:
    try:
        return [{"name": u.name[:120], "started": _iso(u.started)} for u in psutil.users()][:32]
    except (OSError, RuntimeError):
        return []


def _flag(value, on=1) -> bool | None:
    return None if value is None else value == on


def _security() -> dict:
    profiles = [_reg(f"{_FIREWALL}\\{p}", "EnableFirewall") for p in ("DomainProfile", "StandardProfile", "PublicProfile")]
    defender = r"SOFTWARE\Microsoft\Windows Defender"
    disabled = _reg(f"{defender}\\Real-Time Protection", "DisableRealtimeMonitoring")
    # The value is absent while protection is on; only claim "on" if Defender itself is present and readable.
    antivirus = (disabled != 1) if disabled is not None or _reg(defender, "ProductStatus") is not None else None
    return {
        "firewall_enabled": None if any(p is None for p in profiles) else all(p == 1 for p in profiles),
        "antivirus_realtime": antivirus,
        "secure_boot": _flag(_reg(r"SYSTEM\CurrentControlSet\Control\SecureBoot\State", "UEFISecureBootEnabled")),
        "uac_enabled": _flag(_reg(r"SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System", "EnableLUA")),
        "rdp_enabled": _flag(_reg(r"SYSTEM\CurrentControlSet\Control\Terminal Server", "fDenyTSConnections"), on=0),
    }


def _software(limit: int = 800) -> list[dict]:
    if winreg is None:
        return []
    found: dict[tuple[str, str], dict] = {}
    for hive in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
        for root in _UNINSTALL:
            try:
                with winreg.OpenKey(hive, root) as key:
                    names = [winreg.EnumKey(key, i) for i in range(winreg.QueryInfoKey(key)[0])]
            except OSError:
                continue
            for sub in names:
                path = f"{root}\\{sub}"
                name = _reg(path, "DisplayName", hive)
                if not name or _reg(path, "SystemComponent", hive) == 1:
                    continue
                item = {"name": str(name)[:200], "version": str(_reg(path, "DisplayVersion", hive) or "")[:64],
                        "publisher": str(_reg(path, "Publisher", hive) or "")[:120]}
                found[(item["name"].lower(), item["version"])] = item
    return [found[k] for k in sorted(found)][:limit]


def collect_inventory() -> dict:
    parts = {"os": _os_info, "hardware": _hardware, "disks": _disks, "adapters": _adapters,
             "users": _users, "security": _security, "software": _software}
    out: dict = {}
    for key, collect in parts.items():
        try:
            out[key] = collect()
        except Exception:  # one failing source must not lose the rest; the server fills defaults
            continue
    return out
