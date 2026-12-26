# Detection Rules

Source of truth: [`backend/app/detection/rules.py`](../backend/app/detection/rules.py). Rules are pure,
deterministic functions. A match is an indicator to investigate, **not proof of compromise**.

## USB-001: unapproved USB storage
- **Fires when** a USB storage device connects and its status is not `approved`.
- **Severity:** High; Critical if the device is blocklisted.
- **Evidence:** vendor ID, product ID, serial, name, device status.
- **ATT&CK:** T1091, T1052.001.
- **To quieten a legitimate device:** approve it on the USB page.

## PROC-001: executable in a user-writable location
- **Fires when** an `.exe` runs from a user or Windows temp folder, `Downloads`, `Users\Public` or the Recycle Bin.
- **Ignored:** paths inside `venv`, `.venv`, `site-packages`, `node_modules`, `.cargo`, `.rustup`.
- **Severity:** Medium. **Evidence:** PID, parent PID, name, path.
- **ATT&CK:** T1204.002, T1036.
- **False positives:** installers and portable applications.
- **Blind spot:** the developer-folder exclusion could be abused to hide an executable.

## PROC-002: known offensive tool
- **Fires when** the process name is one of `mimikatz`, `lazagne`, `pwdump`, `wce`, `fgdump`, `rubeus`, `sharphound` (`.exe`).
- **Severity:** Critical. **ATT&CK:** T1003.
- **Blind spot:** matching is by file name only, so a renamed tool is not detected.

## NET-001: connection fan-out
- **Fires when** one process holds connections to 40 or more distinct remote address and port pairs in one batch.
- **Ignored:** the `System` process and sockets with no owning process.
- **Severity:** Medium. **Evidence:** endpoint and port counts, up to 10 sample endpoints.
- **ATT&CK:** T1046. **False positives:** browsers and file sync clients.

## RES-001: sustained high CPU
- **Fires when** the last three CPU samples are all 95% or higher.
- **Severity:** Low. **ATT&CK:** T1496.
- **False positives:** builds, video encoding, games.

## Duplicate suppression
An alert is not recreated while an open alert with the same rule key exists for that device and was
created within the window (`ALERT_DEDUPE_MINUTES`, default 15).

## Adding a rule
1. Add a pure function returning `AlertCandidate` objects in `rules.py`, with a stable `rule_id` and `dedupe_key`.
2. Call it from `ingest()` in `backend/app/services/telemetry.py`.
3. Add tests for both a match and a non-match, then document it here.
