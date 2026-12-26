# Architecture

## 1. Style
Modular monolith (FastAPI) + separate agent + separate ML workspace. Strict layering: **API (controllers) → services → repositories → DB**; ML inference behind an interface in `detection/`.

## 2. Data flow
```
Windows PC → Desktop Agent → HTTPS API (device auth) → Validation/Feature extraction
  → ML + Rule detection → Correlation → Risk scoring → PostgreSQL
  → WebSocket → React dashboard → Administrator
```

```mermaid
flowchart LR
  A[Desktop Agent] -- HTTPS + device token --> G[FastAPI /api/v1]
  G --> V[Validation & feature extraction]
  V --> D[Detection: rules + ML]
  D --> C[Correlation]
  C --> R[Risk scoring]
  R --> DB[(PostgreSQL)]
  R --> W[WebSocket hub]
  W --> UI[React dashboard]
  UI -- JWT --> G
  G --> AS[Assistant / RAG - optional]
```

## 3. Layers → code
| # | Layer | Location |
|---|---|---|
| 1 | Endpoint agent | `desktop-agent/` |
| 2-3 | Telemetry collection + API gateway | `backend/app/api/v1/` |
| 4 | Preprocessing / features | `backend/app/detection/features/`, `machine-learning/feature_engineering/` |
| 5 | ML inference | `backend/app/detection/ml/` (loads artifacts from `machine-learning/trained_models/`) |
| 6 | Rule engine | `backend/app/detection/rules/` |
| 7 | Correlation | `backend/app/correlation/` |
| 8 | Risk scoring | `backend/app/risk_engine/` |
| 9 | DB | `backend/app/models/`, `repositories/`, `migrations/` |
| 10 | Realtime | `backend/app/api/v1/ws.py` |
| 11 | Dashboard | `frontend/` |
| 12 | Assistant | `backend/app/assistant/` |
| 13 | Reports | `backend/app/reports/` |

## 4. Technology & versions
| Component | Version (pin in lockfiles) |
|---|---|
| Python | 3.11–3.12 for ML/agent; backend ≥3.11 (tested on 3.14) |
| FastAPI / Starlette / Uvicorn | latest 0.1xx / matching |
| SQLAlchemy 2.x, Alembic, Pydantic v2, pydantic-settings | |
| argon2-cffi, PyJWT | |
| PostgreSQL | 16 |
| Redis | 7 (optional) |
| Node | 20+ (dev uses 24) |
| React 18/19 + Vite + TypeScript strict | |
| Tailwind CSS, shadcn/ui, lucide-react, React Router, TanStack Query, Zustand, Recharts, RHF + Zod | |
| scikit-learn, pandas, numpy, xgboost, lightgbm, shap, joblib | ML workspace (py3.12) |
| psutil, watchdog, pywin32, WMI, httpx, PyInstaller, PySide6 | Agent (py3.12) |

## 5. Authentication design
- Access JWT (HS256, 15 min, claims: `sub`, `org`, `role`, `sid`, `jti`, `exp`) kept **in memory** on the frontend only.
- Refresh token: 256-bit random, stored **SHA-256 hashed** in `sessions`, delivered in `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` cookie, rotated on every use; reuse of a rotated token revokes the whole session family.
- Device auth (Phase 3): one-time enrolment token → per-device secret (hashed) → short-lived device JWT; separate audience from users.

## 6. Folder structure
See PDF section 32; created under `CyberShield-AI/`. Backend internals are split by domain inside each layer.

## 7. Architectural decisions (ADR summary)
1. Modular monolith, not microservices.
2. SQLite for unit tests, PostgreSQL for runtime; portable SQLAlchemy types only.
3. Refresh cookie + in-memory access token (avoids localStorage XSS exposure).
4. Offline replay for network ML until live feature parity is proven.
5. ML artifacts loaded only from a checksum-verified registry (`model_versions.sha256`), never from user uploads.
