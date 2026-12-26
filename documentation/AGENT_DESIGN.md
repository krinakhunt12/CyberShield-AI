# Desktop Agent Design

Python 3.12 service (+ optional PySide6 tray), packaged with PyInstaller. **Transparent and authorised**: installed by an admin, visible in tray/Add-Remove Programs, listed in the privacy notice.

## Modules (`desktop-agent/`)
- `core/` config, identity, lifecycle, logging, graceful shutdown
- `services/` api client (httpx, TLS verify on, cert pinning optional), enrolment, heartbeat, batcher, policy sync
- `collectors/` system metrics (psutil), processes, network connections, Windows event logs (allow-listed IDs only)
- `monitors/` USB (WMI), file activity (watchdog on admin-approved folders)
- `feature_extractors/` aggregation windows (e.g. file-event rates per 10 s)
- `storage/` local SQLite queue (bounded size, TTL), device secret in **Windows Credential Manager/DPAPI**
- `ui/` tray status

## Enrolment & identity
1. Admin creates a one-time enrolment token in the dashboard (expires, single use, org-bound).
2. Agent generates a device UUID, posts token + hostname/OS → receives a device secret (shown once, stored in DPAPI).
3. Agent authenticates with the secret → short-lived device JWT (audience `device`). Revocation in the dashboard stops access immediately.

## Delivery
Batched JSON (configurable size/interval), gzip, per-batch idempotency key, exponential backoff with jitter, bounded queue (drop oldest low-priority first, never drop USB/alert-class events before metrics).

## Data minimisation (hard rules)
Collect: CPU/RAM/disk %, process name/PID/PPID/exe path/start time/CPU/mem, connection 5-tuple metadata + owning PID, USB VID/PID/serial/class, file event *type + path* in approved folders (no contents), allow-listed Windows event IDs.
Never collect: keystrokes, passwords, browser data, clipboard, screenshots, message content, file contents. Command lines are off by default (may contain secrets) and require an explicit policy flag; if on, known secret patterns are redacted.

## Limits (documented honestly)
- Runs in user/admin context; a local administrator can stop it – not tamper-proof.
- Python file watching can miss/lag events and cannot attribute every write to a process.
- Network flow features for ML need Npcap/Scapy + admin rights (stretch).
- USB *blocking* is out of MVP; only monitoring + alerts.

## Testing
Collectors unit-tested with psutil mocks; queue/retry tests with a fake server; integration test against the backend test client.
