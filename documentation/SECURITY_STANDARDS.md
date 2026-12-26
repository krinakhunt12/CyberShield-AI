# Security & Privacy Standards

Baseline: OWASP ASVS L2, OWASP Top 10 (2021), OWASP API Security Top 10 (2023).

## Implemented in Phase 1 (verified by tests in `backend/tests`)
| Control | Implementation |
|---|---|
| Password storage | Argon2id (`argon2-cffi`), automatic rehash on login when parameters change |
| Password policy | ≥ 12 chars, must not contain the email local-part, not in a small common-password denylist |
| Tokens | 15-min HS256 JWT (algorithm pinned, `iss`/`aud`/`exp`/`jti` required); refresh = 256-bit random, hashed at rest, HttpOnly+Secure+SameSite=Strict cookie, rotated per use, **reuse detection revokes the session family** |
| CSRF | Refresh/logout cookie endpoints require `X-Requested-With` header + same-origin `Origin` check; SameSite=Strict |
| Brute force | Per-IP sliding-window rate limit; per-account lockout (5 failures → 15 min, configurable); identical error for unknown user/bad password; dummy hash verify to flatten timing |
| Enumeration | Forgot-password and register-request return uniform responses |
| AuthZ | Permission checks as FastAPI dependencies on every route; default-deny; object-level checks via org scoping in repositories (IDOR protection) |
| Tenant isolation | `organization_id` on rows; repository functions require `org_id`; tested cross-org access returns 404 |
| Input validation | Pydantic v2 models, `extra="forbid"`, length limits |
| SQL injection | SQLAlchemy ORM / bound parameters only |
| Errors | Global handlers: no stack traces, no SQL, request-id for correlation |
| Headers | CSP, X-Content-Type-Options, X-Frame-Options/frame-ancestors, Referrer-Policy, Permissions-Policy, HSTS (when HTTPS) |
| CORS | Explicit origin allow-list from env, credentials only for listed origins, no wildcard |
| Secrets | From env; app **refuses to start in production** with a default/short `SECRET_KEY`; `.env` git-ignored |
| Logging | Structured; log filter scrubs `password`, `token`, `authorization`, `secret`, `cookie` |
| Audit | Auth events + admin actions in `audit_logs`/`authentication_events` |
| Dependencies | `pip-audit` / `npm audit` in CI |

## Planned
Device credential hashing + enrolment tokens (P3) · upload validation, SSRF-safe URL handling (never fetch user URLs) (P6) · checksum-verified model loading (P2/3) · prompt-injection defences, retrieved content treated as untrusted, no auto-executed actions (V3) · optional TOTP 2FA · HTTPS reverse proxy config (deployment/) · retention purge.

## Privacy
Data minimisation per `AGENT_DESIGN.md`; monitoring notice to users; retention per policy; admin approval for sensitive actions; no covert monitoring features will be built.

## Known limitations (Phase 1)
Rate limiter is in-process (single instance) – Redis-backed limiter planned. Password-reset e-mail delivery needs SMTP config; dev mode logs a link instead. 2FA not yet implemented.
