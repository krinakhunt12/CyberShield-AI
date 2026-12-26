# Implementation Roadmap (16 weeks, 8 sprints × 2 weeks)

| Sprint | Weeks | Goal | Exit criteria |
|---|---|---|---|
| 1 | 1-2 | **Phase 1** planning, monorepo, backend auth/RBAC/audit, frontend shell + login | Auth test suite green; login works end-to-end |
| 2 | 3-4 | **Phase 2** ML foundation: datasets, EDA, network IDS binary models, evaluation, registry | Real metrics table generated; artifacts checksummed |
| 3 | 5-6 | **Phase 3a** device enrolment, heartbeat, telemetry ingest, DB repos, alerts model | Simulated agent registers & sends data |
| 4 | 7-8 | **Phase 4** Windows agent: metrics/process/network/USB, queue, retry | Real PC shows online with metrics |
| 5 | 9-10 | **Phase 3b/5** ML inference integration, alerts + WebSocket, dashboard, devices, threat center, incidents | Replay → alert → incident visible live |
| 6 | 11-12 | **Phase 6** process anomaly, USB anomaly, ransomware-like (synthetic), phishing, correlation, risk, XAI | V2 features each with measured eval |
| 7 | 13-14 | Reports, policies, ML performance page, hardening, optional assistant (V3 subset) | Reports export; security review done |
| 8 | 15-16 | **Phase 8** testing, performance, packaging (PyInstaller, Docker), docs, viva prep | Demo script (PDF §37) runs end-to-end |

Gates: complete + test MVP (V1) before any V2/V3 work; ask approval before scope/architecture changes.

## Phase 1 checklist
- [x] 12 planning documents
- [x] Monorepo skeleton, `.gitignore`, `.env.example`, docker-compose, CI
- [x] Backend: config, DB, models, Alembic migration, auth, users, orgs, audit, RBAC, rate limit, headers, errors
- [x] Backend security test suite
- [x] Frontend: Vite + TS strict + Tailwind, router, auth store, login/forgot/reset pages, protected layout, permission gate
- [ ] PostgreSQL run-through (needs Docker/PostgreSQL installed)
- [ ] Playwright E2E (Phase 5)
