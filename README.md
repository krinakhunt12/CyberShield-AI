# CyberShield-AI

Endpoint security monitoring and real-time threat detection: a FastAPI backend, a React dashboard
and a Windows desktop agent. B.Tech IT final-year project.

> **Current status:** authentication, device enrollment, telemetry, **rule-based** detection, alerts,
> USB policy and the live dashboard work. **Machine-learning detection is planned and not built yet.**
> Details and known limitations: [documentation/PROGRESS.md](documentation/PROGRESS.md).

## Features
- **Accounts:** roles (`super_admin`, `security_admin`, `employee`), access requests, password reset, audit log, organization isolation
- **Devices:** one-time enrollment tokens, online status, CPU/RAM/disk charts, processes, network connections, revoke
- **Detection:** rules for USB, process, network and resource activity, with evidence, MITRE ATT&CK IDs and a risk score
- **Alert workflow:** acknowledge, investigate, resolve or mark false positive, assign, add notes
- **Live updates:** WebSocket push with polling fallback
- **Agent:** offline queue, device secret protected by Windows DPAPI, metadata only

## Architecture
```
Windows agent ──HTTPS──▶ FastAPI backend ──▶ SQLite / PostgreSQL
                              ▲
React dashboard ──REST + WebSocket
```

| Folder | Contents |
|---|---|
| `backend/` | FastAPI, SQLAlchemy, Alembic migrations, tests |
| `frontend/` | React, Vite, TypeScript, Tailwind |
| `desktop-agent/` | Python monitoring agent |
| `documentation/` | Requirements, design, roadmap |
| `scripts/` | Synthetic demo scenario |

## Quick start (Windows PowerShell, SQLite, no Docker)
Needs Python 3.11+ and Node.js 20+.

**1. Backend**
```powershell
git clone https://github.com/krinakhunt12/CyberShield-AI.git
cd CyberShield-AI\backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
copy ..\.env.example .env
notepad .env     # set SECRET_KEY, FIRST_SUPERADMIN_EMAIL, FIRST_SUPERADMIN_PASSWORD
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

**2. Frontend** (new terminal, from the repository root)
```powershell
cd frontend
npm ci
npm run dev
```
Open http://localhost:5173 and sign in with the super admin you set in `.env`.
API docs: http://localhost:8000/docs

**3. Agent** (optional): in the web app open **Devices → Add device → Generate token**, then
```powershell
cd desktop-agent
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python main.py enroll --server http://localhost:8000 --token <TOKEN>
.\.venv\Scripts\python main.py run
```

Demo data, troubleshooting and more: [RUN.md](RUN.md).

## Docker (PostgreSQL)
```powershell
copy .env.example .env   # set SECRET_KEY, POSTGRES_PASSWORD, FIRST_SUPERADMIN_*,
                         # and CORS_ORIGINS / FRONTEND_URL to http://localhost:8080
docker compose up --build
```
UI: http://localhost:8080. This path has not been tested on a local machine yet.

## Configuration
All settings come from environment variables. [`.env.example`](.env.example) lists and explains them;
[`frontend/.env.example`](frontend/.env.example) covers the frontend.

## Tests
```powershell
cd backend;          .\.venv\Scripts\python -m pytest -q
cd ..\desktop-agent; .\.venv\Scripts\python -m pip install -r requirements-dev.txt; .\.venv\Scripts\python -m pytest -q
cd ..\frontend;      npm run typecheck; npm test; npm run build
```

## Security
Argon2id password hashing, short-lived JWTs with rotating HttpOnly refresh cookies, account lockout
and rate limiting, server-side role checks, CSRF and strict CORS protection, security headers, log
scrubbing and an audit trail. See [SECURITY.md](SECURITY.md) to report a problem or deploy safely.

**Use the agent only on computers you are authorised to monitor.**
