<div align="center">

# 🛡️ CyberShield-AI

**Endpoint security where every alert explains itself.**

A Windows agent, a FastAPI backend and a live React dashboard that turn endpoint metadata into
alerts with evidence, MITRE ATT&CK IDs and next steps.

[![CI](https://github.com/krinakhunt12/CyberShield-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/krinakhunt12/CyberShield-AI/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-TypeScript-61DAFB?logo=react&logoColor=black)
![Platform](https://img.shields.io/badge/Agent-Windows-0078D4)

</div>

---

> **Project status:** B.Tech IT final-year project. Detection is currently **rule-based**.
> The machine-learning layer in the project name is **planned, not built yet**. See the [roadmap](#-roadmap).

## 📑 Contents
[Why it is different](#-what-makes-it-different) · [Architecture](#-architecture) · [Detection](#-detection-engine) ·
[Privacy](#-privacy-by-design) · [Quick start](#-quick-start) · [Demo](#-try-the-demo-in-two-minutes) ·
[API](#-api-overview) · [Security](#-security) · [Roadmap](#-roadmap)

## ✨ What makes it different

| Principle | What it means here |
|---|---|
| **Explainable alerts** | Each alert carries its rule ID, the evidence that triggered it, ATT&CK techniques and recommended actions |
| **Honest scoring** | The risk score is a published formula, not a black box presented as probability |
| **Privacy first** | Metadata only. No keystrokes, file contents, browser data, screenshots or command lines |
| **Survives outages** | The agent queues telemetry on disk and retries with backoff; the server ignores duplicate batches |
| **Never fakes data** | Demo devices and their alerts carry a visible **SYNTHETIC** badge |

## 🏗 Architecture

```mermaid
flowchart LR
  subgraph EP["Windows endpoint"]
    C["Collectors<br/>metrics · processes · network"] --> Q[("Offline queue<br/>SQLite")]
    U["USB monitor"] --> Q
  end
  subgraph SV["FastAPI backend"]
    I["Ingest and validate"] --> R["Rule engine"] --> A["Alerts and risk score"]
    AU["Auth · RBAC · audit"]
  end
  Q -- "HTTPS + device secret" --> I
  A --> DB[("SQLite / PostgreSQL")]
  A -- WebSocket --> UI["React dashboard"]
  UI -- REST --> AU
```

### From plug-in to alert

```mermaid
sequenceDiagram
  actor Admin
  participant Web as Dashboard
  participant API as Backend
  participant Agent
  Admin->>Web: Generate enrollment token
  Web->>API: Create single-use, expiring token
  Agent->>API: Register with token
  API-->>Agent: Device secret (only its hash is stored server-side)
  loop While running
    Agent->>API: Telemetry batch with unique ID
    API->>API: Store, run rules, suppress duplicates
    API-->>Web: Push new alert over WebSocket
  end
  Admin->>Web: Investigate, or revoke the device
```

## 🔍 Detection engine

| Rule | Detects | Severity | ATT&CK |
|---|---|---|---|
| `USB-001` | Unapproved or blocklisted USB storage | High / Critical | T1091, T1052.001 |
| `PROC-001` | `.exe` running from Temp, Downloads, Public or Recycle Bin | Medium | T1204.002, T1036 |
| `PROC-002` | Known credential-theft or offensive tool name | Critical | T1003 |
| `NET-001` | One process contacting 40+ distinct remote endpoints | Medium | T1046 |
| `RES-001` | CPU at 95%+ for three consecutive samples | Low | T1496 |

**Risk score** = `min(100, sum of open alert weights)`, with Critical 40, High 25, Medium 10, Low 3.

| Score | 0–25 | 26–50 | 51–75 | 76–100 |
|---|---|---|---|---|
| Level | Low | Moderate | High | Critical |

Logic, evidence fields and false-positive notes: [documentation/DETECTION_RULES.md](documentation/DETECTION_RULES.md).

### Alert lifecycle

```mermaid
stateDiagram-v2
  [*] --> new
  new --> acknowledged
  new --> false_positive
  acknowledged --> investigating
  acknowledged --> resolved
  acknowledged --> false_positive
  investigating --> resolved
  investigating --> false_positive
  resolved --> investigating: reopen
  false_positive --> investigating: reopen
```

## 🔐 Privacy by design

| Collected | Never collected |
|---|---|
| CPU, RAM, disk and network byte counts | Keystrokes and passwords |
| Process name, PID, path, CPU and memory use | Command lines and environment variables |
| Connection addresses, ports and owning process | Packet or message contents |
| USB storage vendor, product, serial and name | File contents, browser data, screenshots |

Raw telemetry is purged after 7 days by default. **Install the agent only on computers you are
authorised to monitor, and tell the people who use them.**

## 👥 Roles

| Role | Scope |
|---|---|
| `super_admin` | Whole platform, including organizations |
| `security_admin` | Own organization: employees, devices, alerts, USB approvals, audit log |
| `employee` | Limited, self-service permissions |

Permissions are enforced on the server. One organization cannot see another's data.

## 🚀 Quick start

Windows PowerShell, Python 3.11+, Node.js 20+. Uses SQLite, so no database server is needed.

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

**2. Dashboard** (new terminal, repository root)
```powershell
cd frontend
npm ci
npm run dev
```
Open http://localhost:5173. API docs are at http://localhost:8000/docs.

**3. Agent** (new terminal): in the dashboard open **Devices → Add device → Generate token**, then
```powershell
cd desktop-agent
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python main.py enroll --server http://localhost:8000 --token <TOKEN>
.\.venv\Scripts\python main.py run
```

| Agent command | Purpose |
|---|---|
| `run --once` | Collect and send once, then exit |
| `status` | Connection state and queue size |
| `uninstall --yes` | Remove local secret, queue and config |

## 🎬 Try the demo in two minutes
With the backend and dashboard running, generate a fresh token, then from the repository root:
```powershell
desktop-agent\.venv\Scripts\python scripts\synthetic_scenario.py --token <TOKEN>
```
It registers an invented device, `SYNTHETIC-FIN-WS-07`, and raises four alerts:
`USB-001`, `PROC-001`, `NET-001` and `RES-001`. Their weights add up to 25 + 10 + 10 + 3 = **48, Moderate**.

## 🐳 Docker (PostgreSQL)
```powershell
copy .env.example .env   # set SECRET_KEY, POSTGRES_PASSWORD, FIRST_SUPERADMIN_*,
                         # and CORS_ORIGINS / FRONTEND_URL to http://localhost:8080
docker compose up --build
```
Dashboard: http://localhost:8080. This path has not been tested on a local machine yet.

## ⚙ Configuration
Everything is set through environment variables, explained in [`.env.example`](.env.example) and
[`frontend/.env.example`](frontend/.env.example).

## 🔌 API overview
All routes are under `/api/v1`, except the health checks.

| Area | Endpoints |
|---|---|
| Auth | `/auth/login` `refresh` `logout` `logout-all` `register-request` `forgot-password` `reset-password` `change-password` |
| Users and orgs | `/users` `/users/me` `/users/{id}/approve` `reject` `activate` `deactivate` · `/organizations` |
| Devices | `/devices` `/devices/{id}` `/devices/{id}/revoke` `/devices/enrollment-tokens` |
| Agent | `/agent/register` `/agent/heartbeat` `/agent/telemetry` |
| Alerts | `/alerts` `/alerts/{id}` `timeline` `status` `assign` `notes` · `/ws/alerts` |
| USB, dashboard, audit | `/usb/devices` `/usb/devices/{id}/decision` · `/dashboard/summary` `/dashboard/domains` · `/audit-logs` |
| Health | `/health` `/ready` |

## 🧪 Tests
```powershell
cd backend;          .\.venv\Scripts\python -m pytest -q
cd ..\desktop-agent; .\.venv\Scripts\python -m pip install -r requirements-dev.txt; .\.venv\Scripts\python -m pytest -q
cd ..\frontend;      npm run typecheck; npm test; npm run build
```
CI runs all three on every push, plus a PostgreSQL migration check, `bandit`, `pip-audit` and `npm audit`.

## 🔒 Security
Argon2id passwords · 15-minute access tokens with rotating HttpOnly refresh cookies and reuse detection ·
lockout and rate limits · CSRF, strict CORS and security headers · hashed device secrets, protected on the
endpoint by Windows DPAPI · log scrubbing and audit trail.

Reporting and safe deployment: [SECURITY.md](SECURITY.md).

## ⚠ Known limitations
- No machine-learning detection yet.
- USB rules monitor and alert; they do not block devices at operating-system level.
- Run one backend worker: rate limiting and live updates are held in memory.
- No two-factor authentication yet.
- The agent has no installer, and a local administrator can stop it.

## 🗺 Roadmap
- [x] Accounts, roles, organization isolation, audit log
- [x] Device enrollment, telemetry, Windows agent
- [x] Rule-based detection, alert workflow, live dashboard
- [ ] ML models for network intrusion and process anomalies
- [ ] Phishing URL checks, incidents and reports
- [ ] Agent installer, optional security assistant

## 📚 Documentation
| Topic | File |
|---|---|
| Run and troubleshoot | [RUN.md](RUN.md) |
| Requirements and overview | [SRS](documentation/SRS.md) · [Overview](documentation/PROJECT_OVERVIEW.md) |
| Design | [Architecture](documentation/ARCHITECTURE.md) · [Database](documentation/DATABASE_DESIGN.md) · [API](documentation/API_SPECIFICATION.md) · [Agent](documentation/AGENT_DESIGN.md) |
| Quality | [Security](documentation/SECURITY_STANDARDS.md) · [Testing](documentation/TESTING_STRATEGY.md) · [Progress](documentation/PROGRESS.md) |
| Plans | [Roadmap](documentation/IMPLEMENTATION_ROADMAP.md) · [ML plan](documentation/ML_IMPLEMENTATION_PLAN.md) |

Some design documents describe planned features; [Progress](documentation/PROGRESS.md) says what exists.
