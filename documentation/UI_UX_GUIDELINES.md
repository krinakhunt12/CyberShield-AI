# UI/UX Guidelines

Enterprise SOC dashboard, **dark by default**, optional light mode, responsive, WCAG AA.

## Tokens (from PDF §26)
| Token | Value | Token | Value |
|---|---|---|---|
| bg | #0A0F1F | primary | #3B82F6 |
| sidebar | #0F172A | cyan | #22D3EE |
| card | #111827 | success | #22C55E |
| border | #1E293B | warning | #F59E0B |
| text | #F8FAFC | critical | #EF4444 |
| text-muted | #94A3B8 | | |

Severity: Low = cyan, Medium = amber, High = orange, Critical = red (never colour alone – always label/icon).
Typography: Inter / system UI; 4-px spacing grid; 8-px radii.

## Data provenance badges
Every data panel shows **LIVE**, **REPLAY (dataset)**, **SYNTHETIC** or **MOCK** badge. Mock data is only for scaffolding and never shown alongside real data unlabelled.

## Page map
Public: Login, Forgot password, Reset password, Unauthorized, Not found.
Admin: Dashboard, Devices, Device details, Live monitoring, Threat center, Incident details, Network, Processes, Malware scanner, USB security, USB approvals, Data leakage, Ransomware, Phishing scanner, Email security, Insider threat, AI assistant, ML performance, Reports, Policies, Users, Organizations, Audit logs, Notifications, Profile, Settings.
Employee: My device, Notifications, Report incident, USB request, Phishing scanner.

## Reusable components
DataTable (server pagination/sort/filter), Chart wrappers (Recharts), FilterBar, Dialog/ConfirmDialog, Drawer, Form fields (RHF + Zod), StatusBadge, SeverityBadge, ProvenanceBadge, Skeleton, EmptyState, ErrorState, PermissionGate.

## State & data rules
TanStack Query for server state; Zustand only for auth/session + UI prefs; business logic in `features/*/hooks` & `services`, not in JSX. Every query has loading / empty / error states. Access token lives in memory only.
