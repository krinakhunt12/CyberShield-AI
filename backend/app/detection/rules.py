"""Rule-based detections (deterministic, explainable). ML detectors arrive in Phase 2 and plug in beside these.

Each rule is a pure function returning `AlertCandidate`s so it can be unit-tested without a database.
"""
import re
from collections import defaultdict
from dataclasses import dataclass, field

# Executables that are almost never legitimate on a managed workstation (credential dumping / offensive tooling).
OFFENSIVE_TOOLS = {"mimikatz.exe", "lazagne.exe", "pwdump.exe", "wce.exe", "fgdump.exe", "rubeus.exe", "sharphound.exe"}
_TEMP_PATH = re.compile(r"\\(appdata\\local\\temp|windows\\temp|\$recycle\.bin|users\\public)\\", re.IGNORECASE)
_DOWNLOADS = re.compile(r"\\downloads\\", re.IGNORECASE)
# Developer tooling legitimately lives in user folders (virtualenvs, node_modules): not flagged.
_DEV_TOOLING = re.compile(r"\\(\.?venv|site-packages|node_modules|\.cargo|\.rustup)\\", re.IGNORECASE)
FANOUT_THRESHOLD = 40  # distinct remote endpoints contacted by one process within one batch
HIGH_CPU = 95.0


@dataclass
class AlertCandidate:
    category: str
    rule_id: str
    title: str
    description: str
    severity: str
    evidence: dict
    recommendations: list[str]
    mitre: list[str] = field(default_factory=list)
    dedupe_key: str = ""


def rule_usb(status: str, vendor: str, product: str, serial: str, name: str, hostname: str) -> AlertCandidate | None:
    if status == "approved":
        return None
    blocked = status == "blocked"
    return AlertCandidate(
        category="usb", rule_id="USB-001",
        title=f"{'Blocklisted' if blocked else 'Unapproved'} USB device connected",
        description=f"{name or 'USB device'} ({vendor}:{product}) was connected to {hostname}. Policy requires administrator approval.",
        severity="critical" if blocked else "high",
        evidence={"vendor_id": vendor, "product_id": product, "serial": serial, "name": name, "device_status": status},
        recommendations=[
            "Confirm with the user whether they connected this device.",
            "Review recent file activity on the device (file monitoring arrives in a later phase).",
            "Approve the USB device in USB approvals if it is legitimate, or keep it blocked.",
        ],
        mitre=["T1091", "T1052.001"],
        dedupe_key=f"USB-001:{vendor}:{product}:{serial}",
    )


def rules_process(procs: list[dict]) -> list[AlertCandidate]:
    out: list[AlertCandidate] = []
    seen: set[str] = set()
    for p in procs:
        name = (p.get("name") or "").lower()
        path = p.get("exe_path") or ""
        if name in OFFENSIVE_TOOLS and name not in seen:
            seen.add(name)
            out.append(AlertCandidate(
                "process", "PROC-002", f"Known offensive tool running: {p['name']}",
                f"Process {p['name']} (PID {p['pid']}) matches a known credential-theft / offensive tool name.",
                "critical", {"pid": p["pid"], "name": p["name"], "exe_path": path},
                ["Isolate the machine from the network if this was not an authorised security test.",
                 "Collect the executable for offline analysis; do NOT run it.",
                 "Reset credentials used on this machine."],
                ["T1003"], f"PROC-002:{name}"))
        elif path and name.endswith(".exe") and not _DEV_TOOLING.search(path) and (_TEMP_PATH.search(path) or _DOWNLOADS.search(path)) and f"p:{name}" not in seen:
            seen.add(f"p:{name}")
            out.append(AlertCandidate(
                "process", "PROC-001", f"Executable running from a user-writable location: {p['name']}",
                f"{p['name']} (PID {p['pid']}) runs from {path}. Legitimate software rarely runs from temp/download folders. "
                "This is an indicator to review, not proof of malware.",
                "medium", {"pid": p["pid"], "name": p["name"], "exe_path": path, "ppid": p.get("ppid")},
                ["Check who launched the process and whether the file is expected.",
                 "Verify the file hash against threat intelligence.",
                 "If unrecognised, terminate it from the endpoint and investigate the parent process."],
                ["T1204.002", "T1036"], f"PROC-001:{name}:{path.lower()}"))
    return out


def rule_connection_fanout(conns: list[dict]) -> list[AlertCandidate]:
    per_proc: dict[tuple[int | None, str], set[tuple[str, int]]] = defaultdict(set)
    for c in conns:
        # Sockets without an owning process (e.g. TIME_WAIT on PID 0) cannot be attributed: skip, don't pool them as "unknown".
        if c.get("pid") and c.get("remote_addr") and c.get("remote_port"):
            per_proc[(c.get("pid"), c.get("process_name") or "unknown")].add((c["remote_addr"], c["remote_port"]))
    out = []
    for (pid, name), endpoints in per_proc.items():
        if len(endpoints) >= FANOUT_THRESHOLD and name.lower() not in {"system"}:
            ports = {p for _, p in endpoints}
            out.append(AlertCandidate(
                "network", "NET-001", f"Unusual connection fan-out from {name}",
                f"{name} (PID {pid}) holds connections to {len(endpoints)} distinct remote endpoints "
                f"({len(ports)} ports). This can indicate scanning or beaconing, but browsers and sync clients can also do this.",
                "medium", {"pid": pid, "process": name, "distinct_endpoints": len(endpoints), "distinct_ports": len(ports),
                           "sample": [f"{a}:{p}" for a, p in sorted(endpoints)[:10]]},
                ["Identify the process owner and purpose.", "Compare with the device's normal browsing/sync behaviour.",
                 "Capture network flows for the process if the pattern persists."],
                ["T1046"], f"NET-001:{name}"))
    return out


def rule_sustained_cpu(recent_cpu: list[float]) -> AlertCandidate | None:
    """recent_cpu: newest-last samples. Fires when the last 3 samples are all >= HIGH_CPU."""
    if len(recent_cpu) >= 3 and all(v >= HIGH_CPU for v in recent_cpu[-3:]):
        return AlertCandidate(
            "resource", "RES-001", "Sustained very high CPU usage",
            f"CPU stayed at or above {HIGH_CPU:.0f}% for three consecutive samples.", "low",
            {"last_samples": recent_cpu[-3:]},
            ["Check the top CPU processes on the device page.", "Look for unfamiliar processes (possible cryptominer)."],
            ["T1496"], "RES-001")
    return None
