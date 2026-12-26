# Software Requirements Specification

## 1. Scope
CyberShield AI monitors **authorised** Windows endpoints, detects suspicious activity with rules + ML, and presents alerts/incidents to administrators.

## 2. Actors
Super Admin · Security Administrator · Employee · Device Agent (machine actor).

## 3. Functional requirements

### FR-AUTH (Phase 1)
- FR-AUTH-1 Login with email + password; generic error on failure.
- FR-AUTH-2 Access token (short-lived JWT) + rotating refresh token (HttpOnly cookie).
- FR-AUTH-3 Logout revokes the session; "logout everywhere" revokes all.
- FR-AUTH-4 Accounts are created by an administrator; self-registration creates a *pending* request that an admin approves/rejects.
- FR-AUTH-5 Admin can activate/deactivate users; deactivation revokes sessions.
- FR-AUTH-6 Forgot/reset password via single-use, expiring token (token delivered by e-mail; in dev it is logged to the server console only when `ENVIRONMENT=development`).
- FR-AUTH-7 Failed-login monitoring, temporary lockout, per-IP rate limiting.
- FR-AUTH-8 All auth events audited. Optional TOTP 2FA (planned, V2).

### FR-RBAC
- Roles: `super_admin`, `security_admin`, `employee`. Permission-based checks enforced **server-side**; frontend checks are UX only.
- Every tenant-owned row carries `organization_id`; queries are scoped to the caller's organisation (super admin may cross organisations).

### FR-DEV (Phase 3-4) Device registration with one-time enrolment token → device-specific credential; heartbeat; online/offline; metrics; revoke.
### FR-TEL Telemetry ingestion (metrics, processes, network, USB, file, auth events) with schema validation, batching and size limits.
### FR-DET Detection: network IDS (ML), process anomaly (ML), USB rules (+ML V2), ransomware-like (V2), phishing URL (V2), correlation (V2), risk score 0-100 (V2).
### FR-ALERT Alerts (Low/Medium/High/Critical) with evidence and recommended steps; workflow New → Acknowledged → Under Investigation → Resolved | False Positive; assignment, notes, timeline; WebSocket push.
### FR-XAI SHAP/feature importance, baselines, model version, limitations (V2).
### FR-REPORT Daily/weekly/monthly + per-module reports; CSV/PDF export (V2).
### FR-POLICY Monitoring policies (folders, intervals, thresholds, weights, retention); every change audited. Monitoring policy ≠ OS enforcement.
### FR-ASSIST Optional RAG assistant with permission-aware retrieval and rule-based fallback (V3).

## 4. Non-functional requirements
| ID | Requirement |
|---|---|
| NFR-SEC | OWASP ASVS L2 aligned; see `SECURITY_STANDARDS.md` |
| NFR-PRIV | Data minimisation; no credentials/keystrokes/message content; configurable retention |
| NFR-PERF | Telemetry batch ingest p95 < 500 ms at 100 devices × 1 batch/10 s; model inference < 100 ms/record |
| NFR-REL | Agent queues offline (bounded, encrypted-at-rest optional) and retries with backoff + jitter |
| NFR-SCAL | Modular monolith; Redis optional; DB indexes on (organization_id, device_id, timestamp) |
| NFR-PORT | Runs on 8–16 GB RAM, no GPU; PostgreSQL 16; Windows 10/11 agent |
| NFR-MAINT | Strict TypeScript, typed Python, layered (api → service → repository), ≥ 80 % coverage on auth/RBAC |
| NFR-OBS | Structured JSON logs, request IDs, `/health` & `/ready` |
| NFR-ACC | WCAG AA contrast, keyboard navigable |
| NFR-HONEST | Demo/replay/synthetic data always labelled |

## 5. Hardware / software
Dev: Win 10/11, 8 GB+ RAM, Python 3.12 (ML/agent) and 3.11+ (backend), Node 20+, PostgreSQL 16 or Docker Desktop.

## 6. Out of scope (MVP)
Kernel drivers, tamper protection, real USB blocking, live malware handling, EDR-grade file DLP, paid cloud services.
