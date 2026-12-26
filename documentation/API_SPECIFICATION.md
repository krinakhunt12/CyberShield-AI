# API Specification (`/api/v1`)

OpenAPI/Swagger at `/docs` (disabled when `ENVIRONMENT=production` unless `ENABLE_DOCS=true`).

**Envelope.** Success: resource JSON or `{items, total, page, page_size}` for lists. Error:
```json
{"error": {"code": "string", "message": "human readable", "request_id": "uuid", "details": []}}
```
Never includes stack traces / SQL / secrets. Pagination: `page`, `page_size` (max 100). Sorting: `sort=field,-field`.

## Phase 1 – implemented
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | /health | none | liveness |
| GET | /ready | none | readiness (DB check) |
| POST | /auth/login | none, rate-limited | `{email,password}` → `{access_token, token_type, expires_in, user}` + refresh cookie |
| POST | /auth/refresh | refresh cookie + `X-Requested-With` | rotate refresh, new access token |
| POST | /auth/logout | refresh cookie + `X-Requested-With` | revoke the session family, clear cookie (works even if the access token expired) |
| POST | /auth/logout-all | access token | revoke all sessions |
| POST | /auth/register-request | none, rate-limited | create *pending* account (needs approval) |
| POST | /auth/forgot-password | none, rate-limited | always 202 (no account enumeration) |
| POST | /auth/reset-password | token | set new password, revoke sessions |
| POST | /auth/change-password | access token | |
| GET | /users/me | any user | profile + permissions |
| GET | /users | `users:read` | org-scoped list, filter by status/role |
| POST | /users | `users:manage` | admin-created user |
| POST | /users/{id}/approve | `users:manage` | pending → active |
| POST | /users/{id}/reject | `users:manage` | pending → rejected |
| POST | /users/{id}/activate · /deactivate | `users:manage` | deactivate revokes sessions |
| GET/POST | /organizations | `organizations:manage` (super admin) | |
| GET | /audit-logs | `audit:read` | org-scoped, paginated, filterable |

## Planned (by phase)
- P3: `/devices`, `/devices/register`, `/devices/{id}/heartbeat`, `/telemetry/{metrics|processes|network|usb|file|auth}`, `/alerts`, `/incidents`, `/ws/alerts`
- P4–5: `/policies`, `/models`, `/risk-scores`, `/notifications`
- P6: `/scans/phishing`, `/reports`, `/explanations`
- V3: `/scans/malware`, `/scans/email`, `/assistant`

Device endpoints use a separate device bearer token (audience `device`), never user JWTs.
