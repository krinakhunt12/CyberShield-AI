# How to run CyberShield AI

Current state: accounts, devices, Windows agent, rule-based alerts and the live dashboard work.
Machine-learning detection is not built yet.

All commands are for **Windows PowerShell**, run from the `CyberShield-AI` folder unless stated.

## 0. Prerequisites
| Tool | Version | Check |
|---|---|---|
| Python | 3.11 or newer | `python --version` |
| Node.js | 20 or newer | `node --version` |
| Docker Desktop | optional (only for option B) | `docker --version` |

## Option A: run locally (recommended, no Docker, uses SQLite)

### A1. Backend (terminal 1)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-dev.txt

# create backend\.env from the template
copy ..\.env.example .env
notepad .env
```
Edit `backend\.env` and set these lines (leave the rest):
```
ENVIRONMENT=development
DATABASE_URL=sqlite:///./cybershield.db
SECRET_KEY=<paste output of the command below>
FIRST_SUPERADMIN_EMAIL=you@example.com
FIRST_SUPERADMIN_PASSWORD=<12+ chars, 3 of: lower, UPPER, digits, symbols>
FIRST_ORGANIZATION_NAME=My Organization
```
Generate a key:
```powershell
.\.venv\Scripts\python -c "import secrets; print(secrets.token_urlsafe(48))"
```
Create tables and start the API:
```powershell
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```
- Health: http://localhost:8000/health  ·  API docs: http://localhost:8000/docs
- The first super admin is created automatically on first start (only when the users table is empty). Afterwards you can delete the two `FIRST_SUPERADMIN_*` lines.

### A2. Frontend (terminal 2)
```powershell
cd frontend
npm install
npm run dev
```
Open **http://localhost:5173** and sign in with the super admin e-mail/password from `.env`.
The dev server proxies `/api` to port 8000, so no CORS setup is needed.

### A3. Run the Windows agent (terminal 3)
The agent is a separate Python program that reports **metadata only** (CPU/RAM/disk, process names and paths, connection addresses, USB storage events). It never collects keystrokes, passwords, file contents, browser data or command lines. Install it only on computers you are authorised to monitor.
```powershell
cd desktop-agent
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
```
1. In the web app open **Devices -> Add device -> Generate token** (needs the admin account). Copy the shown commands, or run:
```powershell
.\.venv\Scripts\python main.py enroll --server http://localhost:8000 --token <TOKEN>
.\.venv\Scripts\python main.py run          # keeps running; Ctrl+C stops it cleanly
.\.venv\Scripts\python main.py status       # shows connection state and queue size
.\.venv\Scripts\python main.py uninstall --yes   # removes local secret, queue and config
```
2. The device shows **Online** within seconds with live CPU/RAM/disk charts, processes and connections.
3. Plug in a USB flash drive: a USB-001 alert appears (unapproved device). Approve it under **USB** and later connections stay quiet.
The device secret is encrypted with Windows DPAPI on disk. If the backend is down, the agent queues data in a local SQLite file and sends it when the server is back.

### A4. Demonstration data (clearly labelled SYNTHETIC)
To see the alert workflow without a threat, run an invented scenario (registers a fake device `SYNTHETIC-FIN-WS-07`; create a fresh token first):
```powershell
desktop-agent\.venv\Scripts\python scripts\synthetic_scenario.py --server http://localhost:8000 --token <TOKEN>
```
Everything it produces carries a **SYNTHETIC** badge in the UI. It is not real monitoring.

### A5. What to try
1. **Dashboard**: live numbers, alerts by severity (24 h), categories, status and the recent-alerts table. With no data it shows empty states, never fake numbers. The top-right dot says **Live** when the WebSocket push is connected, **Polling** otherwise.
2. **Threats**: filter/sort alerts, click one for evidence, MITRE ATT&CK IDs and recommended steps; Acknowledge -> Investigate -> Resolve / False positive, assign to yourself, add notes (timeline).
3. **Devices -> a device**: charts, processes, network, USB events, alerts, **Revoke** (agent credentials stop working immediately).
4. **USB**: approve/block devices (monitoring policy only, no OS-level blocking). **Audit**: who did what.
5. **Users**: approve/reject access requests. Sign out, click **Request access** (organization code = org name in lowercase with dashes), approve it as admin.
6. **Forgot password**: the reset link is printed in the **backend terminal** (`DEV-MAIL ...`).
7. API docs: http://localhost:8000/docs

## Option B: Docker + PostgreSQL
```powershell
copy .env.example .env
notepad .env        # set POSTGRES_PASSWORD, SECRET_KEY, FIRST_SUPERADMIN_*, CORS_ORIGINS and FRONTEND_URL (http://localhost:8080); keep ENVIRONMENT=development for http://localhost
docker compose up --build
```
UI: http://localhost:8080 · API: http://localhost:8000. Stop with `Ctrl+C`, then `docker compose down` (add `-v` to wipe the database).
*This path has not been tested on the dev machine (Docker not installed there).*

## Tests and checks
```powershell
# backend (78 tests, ~1 min)
cd backend
.\.venv\Scripts\python -m pytest -q
.\.venv\Scripts\python -m bandit -q -r app -ll
.\.venv\Scripts\python -m pip_audit -r requirements.txt

# agent (26 tests)
cd ..\desktop-agent
.\.venv\Scripts\python -m pytest -q

# frontend (16 tests)
cd ..\frontend
npm run typecheck
npm test
npm run build
npm audit
```

## Troubleshooting
| Problem | Fix |
|---|---|
| `SECRET_KEY` / validation error on start | In `ENVIRONMENT=production` a random key of 32+ chars is mandatory. Use `development` locally. |
| "no such table" / Bootstrap failed in the log | Run `python -m alembic upgrade head` from `backend`. |
| Cannot sign in | Password must satisfy the policy; after 5 wrong attempts the account locks for 15 minutes (restart with a fresh `cybershield.db` to reset in dev). |
| `429 Too many requests` | Wait one minute (rate limit). |
| Port in use | Change `--port` (and `VITE_BACKEND_URL` for the frontend: `$env:VITE_BACKEND_URL="http://localhost:8001"; npm run dev`). |
| Reset link not arriving | Dev mode prints it in the backend console; real e-mail needs `SMTP_*` settings. |

## Where things are
`documentation/` plans · `documentation/PROGRESS.md` verified status · `documentation/SECURITY_STANDARDS.md` security design.


cd backend
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
