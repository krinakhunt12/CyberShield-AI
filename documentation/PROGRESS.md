# Progress & Known Limitations

_Only features that are implemented **and** tested are marked done. Results below were actually run on 2026-12-22 (Windows 11, Python 3.14.7, Node 24)._

## Phase 0 – Planning: DONE
12 planning documents in `documentation/`.

## Phase 1 – Foundation: DONE (with caveats below)

### Completed & verified
| Area | Evidence |
|---|---|
| Backend auth (login, refresh rotation + reuse detection, logout, logout-all, register-request, forgot/reset/change password) | `pytest`: **42 passed** |
| RBAC, privilege-escalation rules, org isolation (cross-tenant → 404), audit logs, pagination bounds | included in the 42 |
| Platform security (headers, CORS, error sanitisation, body limit, log scrubbing, prod secret guard, SQLi payloads inert) | included in the 42 |
| Alembic migration `0001` | `upgrade head` → `check` (no drift) → `downgrade base` → `upgrade head` on SQLite; PostgreSQL SQL renders offline (not run against a live server) |
| Static / dependency scans | `bandit -ll`: no findings · `pip-audit`: no known vulnerabilities · `npm audit`: 0 vulnerabilities |
| Live server smoke test (uvicorn + curl) | login, `/users/me`, 401 without token, refresh 403 without CSRF header / 200 with it, `/health`, `/ready`, cookie flags, security headers; no password in server log |
| Frontend | `tsc -b` (strict) clean · `vitest`: **8 passed** · `vite build` OK |

### Created
- `backend/` (app: core, database, models, schemas, repositories, services, api/v1; migrations; 3 test modules; Dockerfile)
- `frontend/` (auth pages, protected routes, layout, dashboard shell, Users admin page, API client, store, 1 test file; Dockerfile + nginx CSP config)
- Root: `docker-compose.yml`, `.env.example`, `.gitignore`, `README.md`, `.github/workflows/ci.yml`
- `documentation/*.md` (12 files)

### Not verified / known issues
1. **Docker and PostgreSQL are not installed locally** → `docker compose up`, the Dockerfiles, and the migration on a real PostgreSQL are untested here (CI is configured to test the migration on PostgreSQL).
2. **Browser UI was not exercised manually** (no Playwright yet); the frontend is covered by unit tests, typecheck and build only. Playwright E2E is planned for Phase 5.
3. Local Python is 3.14; the Dockerfile/CI use 3.12. ML (Phase 2) and the agent (Phase 4) should use a Python 3.12 venv.
4. Rate limiter is in-process (single instance); Redis-backed limiter planned.
5. Password-reset email needs SMTP in non-development environments (development prints the link to the server console).
6. TOTP two-factor authentication is not implemented (column reserved).
7. Refresh-token failures do not clear the cookie server-side (the cookie simply stops working; logout clears it).
8. The password reset link carries the token in the query string; the page removes it from the URL immediately and the app sends `Referrer-Policy: no-referrer`.
9. Backend test suite takes ~1 minute (Argon2 hashing in many tests).
10. Main frontend bundle is ~554 kB (the chart page is split out); further splitting is optional.

## Phases 3-5 – Backend telemetry/alerts, Windows agent, real-data dashboard: DONE (rule-based, no ML yet)

### Verified (all actually run, 2026-12-22)
- Backend: **74 tests pass** (identity/RBAC/isolation/platform security + device enrollment, agent auth, idempotent ingest, detection rules, risk score, alert workflow, tenant isolation, WebSocket auth). `bandit -ll` clean (re-run after the final rule edits), `pip-audit` clean.
- Migration 0002 applied to the live SQLite DB; `alembic check` shows no drift; downgrade/upgrade round-trip works on SQLite. PostgreSQL: not run (not installed).
- Agent: 26 tests pass (incl. a real PowerShell PnP query and live psutil collectors).
- Frontend: typecheck clean, 16 tests pass, production build OK, `npm audit` 0 vulnerabilities. Device page lazy-loaded (charts).
- **Live end-to-end on this machine:** admin login -> enrollment token -> real agent enrolled -> device Online with 5+ metric samples, 100 processes, 200 connections -> WebSocket push received through the Vite proxy -> backend restarted while the agent ran: the agent queued the batch, retried with backoff and delivered it (queue back to 0).
- Synthetic scenario run: USB-001, PROC-001, NET-001, RES-001 alerts created for `SYNTHETIC-FIN-WS-07` and labelled SYNTHETIC.
- The first live run exposed 3 false positives on the real machine (python.exe inside a dev virtualenv under Downloads; unattributed sockets pooled as "unknown" for fan-out; CPU counter unprimed). Fixed with tests and re-verified; the old alerts were closed as false positives through the normal workflow.

### Deviations from the plan / not done
1. No `device_heartbeats` table: `devices.last_heartbeat_at` is used (the online state is `now - last_heartbeat < 90 s`).
2. USB monitor covers **removable USB storage** only (Get-PnpDevice USBSTOR), not every USB device; it reports policy, it does not block anything at OS level.
3. Agent: no tray UI, no file-system monitoring, no PyInstaller `.exe`, no Windows service wrapper (run it from a terminal or Task Scheduler). Agent only tested on Windows with Python 3.14.
4. Detection is **rule-based**; there is no ML yet (the PDF's Phase 2). Alerts say `source: rule`.
5. The real-time hub is in-process: it works for one backend worker; multiple workers would need Redis pub/sub.
6. Device revoke is permanent in this version (re-enroll requires removing the record).
7. Risk score is a transparent heuristic (documented), not a calibrated probability.
8. Frontend is not tested in a real browser by me (no browser automation); behaviour is covered by component tests, the build, and live API/WebSocket checks. Please eyeball the UI once.
9. The first-admin password and secrets live only in the gitignored `backend/.env`.

### Remaining (not started)
Phase 2 ML foundation · Phase 6 advanced modules (phishing, file scan, incidents, reports) · Phase 7 assistant · Phase 8 packaging (agent .exe, installer, CI for the agent).

### Next: Phase 2 – Machine learning foundation
Dataset acquisition and licence documentation (CICIDS2017 first), EDA notebook, leakage-safe preprocessing, binary models (LR, DT, RF, XGBoost, LightGBM, Isolation Forest), measured evaluation, checksummed model artifacts + registry. Needs a Python 3.12 venv and ~1-2 GB for the dataset.
