# Database Design (PostgreSQL 16, SQLAlchemy 2, Alembic)

Conventions: UUID primary keys, `created_at`/`updated_at` (UTC, timezone-aware), `organization_id` on every tenant-owned table, FK `ON DELETE` explicit, indexes on `(organization_id, ...)` and time columns. High-volume telemetry tables (`device_metrics`, `process_logs`, `network_flows`, `file_events`) are candidates for time partitioning + retention jobs (Phase 3).

## Implemented in Phase 1
`organizations, users, roles, permissions, role_permissions, user_roles, sessions, login_attempts (→ authentication_events), password_reset_tokens, audit_logs`.

## ER diagram (full target)
```mermaid
erDiagram
  organizations ||--o{ users : has
  organizations ||--o{ devices : owns
  users ||--o{ user_roles : has
  roles ||--o{ user_roles : grants
  roles ||--o{ role_permissions : has
  permissions ||--o{ role_permissions : in
  users ||--o{ sessions : opens
  users ||--o{ authentication_events : generates
  devices ||--o{ device_credentials : authenticates
  devices ||--o{ device_heartbeats : sends
  devices ||--o{ device_metrics : reports
  devices ||--o{ process_logs : reports
  devices ||--o{ network_flows : reports
  devices ||--o{ usb_events : reports
  usb_devices ||--o{ usb_events : seen_in
  usb_devices ||--o{ usb_approval_requests : requested
  devices ||--o{ file_events : reports
  devices ||--o{ anomaly_events : flagged
  model_versions ||--o{ model_predictions : produced
  model_versions ||--o{ model_evaluations : measured
  model_predictions ||--o{ threats : yields
  threats ||--o{ alerts : raises
  alerts }o--o| incidents : grouped_in
  incidents ||--o{ incident_evidence : has
  incidents ||--o{ incident_comments : has
  devices ||--o{ risk_scores : scored
  organizations ||--o{ security_policies : configures
  users ||--o{ notifications : receives
  users ||--o{ assistant_conversations : owns
  assistant_conversations ||--o{ assistant_messages : contains
  organizations ||--o{ reports : generates
  organizations ||--o{ audit_logs : records
  users ||--o{ malware_scans : runs
  users ||--o{ phishing_scans : runs
  users ||--o{ email_scans : runs
```

## Phase 1 tables
| Table | Key columns |
|---|---|
| organizations | id, name (unique), is_active |
| users | id, organization_id FK, email (unique, lowercase), full_name, password_hash (argon2id), status (`pending/active/inactive/rejected`), failed_login_count, locked_until, last_login_at, totp_secret (nullable, reserved) |
| roles | id, name (unique), description |
| permissions | id, code (unique, e.g. `users:manage`) |
| role_permissions | role_id, permission_id (PK pair) |
| user_roles | user_id, role_id (PK pair) |
| sessions | id, user_id, family_id, refresh_token_hash (unique), user_agent, ip, expires_at, revoked_at, rotated_at |
| authentication_events | id, organization_id?, user_id?, email_attempted, event_type, success, ip, user_agent, created_at |
| password_reset_tokens | id, user_id, token_hash (unique), expires_at, used_at |
| audit_logs | id, organization_id?, actor_user_id?, action, entity_type, entity_id, details (JSON, secrets scrubbed), ip, created_at |

Remaining tables from PDF §27 are added by migration in their phase; each phase's migration + this doc are updated together.

## Retention
`security_policies.retention_days` per telemetry class; nightly purge job (Phase 3).
