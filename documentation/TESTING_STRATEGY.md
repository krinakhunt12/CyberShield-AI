# Testing Strategy

| Layer | Tools | Scope |
|---|---|---|
| Backend unit/integration | pytest, httpx TestClient, SQLite in-memory | auth flows, RBAC matrix, org isolation, lockout, token rotation/reuse, headers, error shape |
| Backend DB | pytest + PostgreSQL service in CI | migrations apply cleanly (`alembic upgrade head`) |
| Frontend | Vitest + Testing Library; Playwright E2E | forms (Zod), auth store, route guards, permission gates |
| Agent | pytest, mocks | collectors, queue, retry, shutdown (Phase 4) |
| ML | pytest | schema validation, preprocessing, leakage checks (fit-on-train-only), latency, FPR (Phase 2) |
| Security | pip-audit, npm audit, bandit (CI) | dependency & static checks |

Principles: tests assert security properties (not just happy paths); results are recorded in `PROGRESS.md` as actually run; demos use harmless simulations only.
CI (`.github/workflows/ci.yml`): backend tests, frontend typecheck/test/build, audits.
