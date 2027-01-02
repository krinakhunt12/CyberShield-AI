# Frontend Design Document — CyberShield AI

> Comprehensive design-level reference matching the actual implementation in `frontend/` and reconciled against [UI_UX_GUIDELINES.md](UI_UX_GUIDELINES.md), [ARCHITECTURE.md](ARCHITECTURE.md), and [PROGRESS.md](PROGRESS.md).

---

## 1. Overview & Design Principles

CyberShield AI's frontend is an enterprise **Endpoint Security Operations (SOC) Dashboard** built as a React Single-Page Application (SPA).

### Core Principles
1. **Honest real-data UX (no fake metrics):** Every query renders explicit loading, empty, and error states. When no devices or alerts exist, the UI shows actionable empty states rather than placeholder numbers.
2. **Data provenance labelling:** Invented demonstration records carry a visible `SYNTHETIC` badge (`SyntheticBadge`). Alerts disclose `source` (currently rule-based) and risk scores explicitly state they are a heuristic, not a calibrated probability.
3. **Dark-first glassmorphic SOC aesthetic:** Deep obsidian background with a violet radial header glow, translucent layered cards (`.glass`), and subtle glow indicators for live state and gauges. Light-mode tokens exist in CSS (`html.light`), though dark mode (`<html class="dark">`) is the active default.
4. **Defense-in-depth client security:** Access JWT lives strictly in memory (never `localStorage`/`sessionStorage`). The refresh token stays in an `HttpOnly; SameSite=Strict` cookie. All UI permission checks are UX-only; the backend enforces authorization independently.
5. **Accessibility by default:** Semantic landmarks, keyboard `Escape` handling and focus restoration in dialogs/drawers, ARIA live regions for WebSocket status, non-color-only severity/status badges (text + color dot), and `aria-invalid` / `aria-describedby` form error wiring.
6. **Metadata transparency:** Process, network, and USB panels clearly communicate what is and is not collected (no command lines, no network payloads, USB policy is monitoring-only rather than OS-level blocking).

---

## 2. Tech Stack & Tooling

Versions below are from [frontend/package.json](../frontend/package.json):

| Category | Technology | Version | Purpose |
|---|---|---|---|
| Runtime / Build | React + React DOM | `^19.3.1` | UI rendering |
| Bundler | Vite | `^8.4.5` | Dev server, proxy, production bundling (`sourcemap: false`) |
| Language | TypeScript | `~7.1.2` | Strict type checking (`tsc -b`) |
| Styling | Tailwind CSS + `@tailwindcss/vite` | `^4.3.5` | Utility-first styling & CSS `@theme` tokens |
| Class Helpers | `class-variance-authority`, `clsx`, `tailwind-merge` | `^0.7.1` / `^2.1.1` / `^3.7.3` | Variant-driven UI primitives (`cn()`) |
| Icons | `lucide-react` | `^1.95.0` | Consistent vector iconography |
| Routing | `react-router-dom` | `^7.18.8` | Browser router, protected routes, URL search params |
| Server State | `@tanstack/react-query` | `^5.108.9` | Caching, background polling, query invalidation |
| Client State | `zustand` | `^5.1.1` | In-memory auth session store only |
| Forms & Validation | `react-hook-form` + `zod` + `@hookform/resolvers` | `^7.94.0` / `^4.6.7` / `^7.0.25` | Schema-validated auth forms |
| Charts | `recharts` | `^3.11.3` | Lazy-loaded CPU/RAM/Disk time-series chart on device detail page |
| Linting | `oxlint` | `^1.98.0` | Static linting |
| Testing | Vitest + Testing Library (`react`, `jest-dom`, `user-event`) + `jsdom` | `^5.1.2` | Unit & component integration tests |

### NPM Scripts & Dev Proxy
- `npm run dev` — Starts Vite dev server on `http://localhost:5173`. Proxies `/api` (HTTP + WebSocket, `changeOrigin: false`) to `VITE_BACKEND_URL` (default `http://localhost:8000`) so `SameSite=Strict` cookies and CSRF headers behave identically to production.
- `npm run build` — Runs `tsc -b && vite build` (source maps disabled).
- `npm run typecheck` — Runs `tsc -b`.
- `npm run lint` — Runs `oxlint`.
- `npm run test` — Runs `vitest run` (`jsdom` environment, `tests/setup.ts`).
- `npm run audit:deps` — Runs `npm audit --audit-level=high`.

---

## 3. Directory Structure

```text
frontend/
├── index.html                        # HTML shell (dark class, no-referrer meta)
├── vite.config.ts                    # Tailwind plugin, @ alias, /api WS proxy, Vitest config
├── deployment-nginx.conf             # Production nginx reverse proxy + CSP & security headers
├── package.json
├── public/                           # Static assets (favicon.svg)
├── src/
│   ├── main.tsx                      # QueryClient setup, silent restoreSession(), RouterProvider
│   ├── index.css                     # Tailwind v4 @theme tokens, dark/light vars, .glass utility
│   ├── components/
│   │   ├── AuthShell.tsx             # Centered card layout for public auth pages
│   │   ├── Logo.tsx                  # Brand mark (favicon.svg) + wordmark
│   │   ├── PermissionGate.tsx        # UX-only conditional renderer based on user.permissions
│   │   └── ui/                       # Reusable design-system primitives
│   │       ├── alert.tsx             # Inline error/success/info banner
│   │       ├── badges.tsx            # SeverityBadge, StatusPill, SyntheticBadge, RiskMeter
│   │       ├── button.tsx            # CVA button (primary, outline, danger, ghost; sm/md/lg)
│   │       ├── card.tsx              # Basic bordered card surface
│   │       ├── field.tsx             # Labelled input with accessible error wiring
│   │       ├── overlay.tsx           # Modal / slide-over side drawer (focus + Escape handling)
│   │       └── states.tsx            # Loading, ErrorState, EmptyState, PageHeader
│   ├── features/
│   │   ├── ErrorPages.tsx            # UnauthorizedPage, NotFoundPage
│   │   ├── auth/
│   │   │   ├── authService.ts        # login, logout, restoreSession, registerRequest, forgot/reset
│   │   │   ├── schemas.ts            # Zod schemas (password policy mirror)
│   │   │   ├── LoginPage.tsx
│   │   │   ├── RequestAccessPage.tsx
│   │   │   ├── ForgotPasswordPage.tsx
│   │   │   └── ResetPasswordPage.tsx # Strips secret token from URL immediately
│   │   ├── dashboard/
│   │   │   ├── DashboardPage.tsx     # Main SOC command center
│   │   │   ├── Widgets.tsx           # PostureHero, Gauge, Sparkline, DevicePulse, TopProcesses,
│   │   │   │                         # NetworkActivity, ActivityFeed, MitreCoverage, HourStrip
│   │   │   ├── Cards.tsx             # Card wrapper, AlertsBySeverity, CategoryOrbit, StatusTicks
│   │   │   ├── Domains.tsx           # DomainIntelligence (filters, SVG FlowMap, detail drawer)
│   │   │   └── Insights.tsx          # ActionList ("Needs your attention"), DeviceProfile + USB
│   │   ├── alerts/
│   │   │   ├── AlertsPage.tsx        # Threat center table, filters, sorting, pagination
│   │   │   └── AlertDrawer.tsx       # Side drawer: workflow transitions, MITRE, evidence, timeline
│   │   ├── devices/
│   │   │   ├── DevicesPage.tsx       # Fleet table, search, enrollment token modal
│   │   │   └── DeviceDetailPage.tsx  # Lazy-loaded: Recharts line chart, tabs, revoke dialog
│   │   ├── usb/
│   │   │   └── UsbPage.tsx           # USB storage policy table (approve/block/reset)
│   │   ├── users/
│   │   │   └── UsersPage.tsx         # User directory & access request approvals
│   │   └── audit/
│   │       └── AuditPage.tsx         # Paginated audit log viewer
│   ├── hooks/
│   │   └── useLiveUpdates.ts         # WebSocket client with first-message auth & backoff
│   ├── layouts/
│   │   └── AppLayout.tsx             # Framed glass shell, top nav pills, live status, user menu
│   ├── lib/
│   │   └── utils.ts                  # cn() helper (clsx + tailwind-merge)
│   ├── routes/
│   │   ├── index.tsx                 # Route definitions & lazy splitting
│   │   └── ProtectedRoute.tsx        # Auth + permission route guard
│   ├── services/
│   │   └── api.ts                    # fetch wrapper, ApiError, single-flight refreshSession()
│   ├── stores/
│   │   └── auth.ts                   # Zustand auth store + hasPermission()
│   ├── types/
│   │   └── api.ts                    # Shared TypeScript interfaces matching backend schemas
│   └── utils/
│       └── format.ts                 # timeAgo, fmtDate, pct, label
└── tests/
    ├── setup.ts                      # Vitest / Testing Library setup
    ├── auth.test.tsx                 # Schema, LoginPage, ProtectedRoute tests
    └── pages.test.tsx                # DashboardPage, AlertDrawer, DevicesPage tests
```

---

## 4. Visual Design System & Tokens

> **Note on design evolution:** The initial [UI_UX_GUIDELINES.md](UI_UX_GUIDELINES.md) draft specified a slate/blue palette (`#0A0F1F` / `#3B82F6`). The **implemented** theme in [frontend/src/index.css](../frontend/src/index.css) uses a darker obsidian/violet/pink SOC palette. The table below documents the exact implemented tokens.

### Color Palette (`@theme` in `src/index.css`)

| Token | Dark (default) | Light (`html.light`) | Usage |
|---|---|---|---|
| `--color-bg` | `#050509` | `#f6f5fb` | Page backdrop (paired with top violet radial glow in dark mode) |
| `--color-sidebar` | `#0a0a12` | `#ffffff` | Reserved / shell contrast surface |
| `--color-card` | `#0d0d16` | `#ffffff` | Card bottom gradient & input surface |
| `--color-card-2` | `#12121d` | `#f1effa` | Card top gradient, nav pill container, chips |
| `--color-border` | `#1f1d2e` | `#e4e1f2` | Borders, dividers, chart grids |
| `--color-primary` / `--color-violet` | `#8b5cf6` | `#8b5cf6` | Primary buttons, focus ring, accents, links |
| `--color-pink` | `#ec4899` | `#ec4899` | Secondary gradients, active nav pill, heat strip |
| `--color-amber` / `--color-warning` | `#f59e0b` | `#f59e0b` | Warnings, `new` status, synthetic badges, polling dot |
| `--color-cyan` | `#a78bfa` | `#a78bfa` | Soft violet info accent & auth links |
| `--color-success` | `#22c55e` | `#22c55e` | Online state, live WS dot, resolved status |
| `--color-critical` | `#ef4444` | `#ef4444` | Critical alerts, errors, destructive actions |
| `--color-fg` | `#f8fafc` | `#14121f` | Primary foreground text |
| `--color-muted` | `#9a98b0` | `#5f5b78` | Secondary labels, metadata, captions |

### Semantic Data Colors
- **Alert severity (`SEVERITY_COLOR` in `badges.tsx`):**
  - `low`: `#8d8aa3`
  - `medium`: `#f5b544`
  - `high`: `#e052c2`
  - `critical`: `#ef4444`
- **Risk levels (`LEVEL_COLOR` in `Widgets.tsx`):**
  - `low`: `#22c55e`, `moderate`: `#f5b544`, `high`: `#e052c2`, `critical`: `#ef4444`
- **Alert workflow status (`STATUS_COLORS` in `Cards.tsx` / `STATUS_DOT` in `badges.tsx`):**
  - `new`: amber (`#f59e0b`), `acknowledged`: pink (`#ec4899`), `investigating`: violet (`#8b5cf6`), `resolved`: success (`#22c55e`), `false_positive`: slate/muted (`#64748b`)
- **Entity / policy statuses (`STATUS_DOT`):**
  - `approved` / `online`: `bg-success`, `unapproved`: `bg-amber`, `offline`: `bg-muted`, `blocked` / `revoked`: `bg-critical`

### Typography, Surfaces & Focus
- **Font stack:** `Inter, ui-sans-serif, system-ui, "Segoe UI", sans-serif`
- **Glass surface (`.glass`):** `linear-gradient(180deg, var(--color-card-2), var(--color-card))`, `1px solid var(--color-border)`, `border-radius: 1.25rem` (`20px`)
- **Outer application frame (`AppLayout`):** `max-w-[1500px]`, `rounded-[2rem]`, `border border-border`, `bg-black/60`, `backdrop-blur`, `shadow-2xl`
- **Focus indicator:** `:focus-visible { outline: 2px solid var(--color-violet); outline-offset: 2px; }`
- **Backdrop glow:** `radial-gradient(900px 260px at 70% -80px, rgba(168, 85, 247, 0.35), transparent 70%)`

---

## 5. Layout & Navigation Architecture

```mermaid
flowchart TD
  Main["main.tsx (QueryClient + restoreSession)"] --> Router["React Router"]
  Router --> Public["Public Routes (AuthShell)"]
  Router --> Guard["ProtectedRoute (auth check)"]
  Public --> Login["/login"]
  Public --> Req["/request-access"]
  Public --> Forgot["/forgot-password"]
  Public --> Reset["/reset-password"]
  Public --> Unauth["/unauthorized"]
  Guard --> Layout["AppLayout (Header + Live WS + Outlet)"]
  Layout --> Dash["/ DashboardPage"]
  Layout --> GDev["devices:read"]
  GDev --> Devs["/devices DevicesPage"]
  GDev --> DevD["/devices/:id DeviceDetailPage (lazy)"]
  GDev --> Usb["/usb UsbPage"]
  Layout --> GAl["alerts:read"]
  GAl --> Alerts["/alerts AlertsPage"]
  Layout --> GUsr["users:read"]
  GUsr --> Users["/users UsersPage"]
  Layout --> GAud["audit:read"]
  GAud --> Audit["/audit AuditPage"]
  Router --> NF["* NotFoundPage"]
```

### Route Map

| Path | Component | Access / Guard | Notes |
|---|---|---|---|
| `/login` | `LoginPage` | Public | Redirects authenticated users to prior `location.state.from` or `/` |
| `/request-access` | `RequestAccessPage` | Public | Self-service org access request (`pending` status) |
| `/forgot-password` | `ForgotPasswordPage` | Public | Triggers reset email (console log in dev mode) |
| `/reset-password` | `ResetPasswordPage` | Public | Captures `?token=`, strips URL via `history.replaceState` |
| `/unauthorized` | `UnauthorizedPage` | Public | Shown when authenticated user lacks route permission |
| `/` | `DashboardPage` | Authenticated | Employees without `alerts:read` see an info banner & make zero dashboard API calls |
| `/devices` | `DevicesPage` | `devices:read` | Search, pagination, `Add device` modal (`devices:manage`) |
| `/devices/:id` | `DeviceDetailPage` | `devices:read` | Lazy-loaded (`React.lazy` + `Suspense`) to code-split Recharts |
| `/alerts` | `AlertsPage` | `alerts:read` | Filterable table; `?open=<id>` opens `AlertDrawer` |
| `/usb` | `UsbPage` | `devices:read` | Policy decisions require `usb:approve` |
| `/users` | `UsersPage` | `users:read` | Approval/deactivation actions require `users:manage` |
| `/audit` | `AuditPage` | `audit:read` | Read-only paginated audit trail |
| `*` | `NotFoundPage` | Public | Fallback 404 |

### Top Bar (`AppLayout.tsx`)
- **Left:** `Logo` (SVG shield + gradient wordmark + `ENDPOINT WATCH` tagline).
- **Center (wraps below on narrow viewports):** Scrollable horizontal pill navigation bar showing only routes permitted for the signed-in user. Active route gets a violet-to-pink gradient pill with ambient shadow.
- **Right:**
  - Live connection status indicator (`Live` green glow dot vs. `Polling` amber dot) using `role="status"` and `aria-live="polite"`.
  - Notifications button (disabled placeholder, marked `coming soon`).
  - Sign out button (`logout()` + navigate to `/login`).
  - Avatar badge showing user initials with role tooltip.

---

## 6. Component Architecture

### Reusable UI Primitives (`src/components/ui/`)
| Component | Key Props / Variants | Responsibility |
|---|---|---|
| `Button` | `variant`: `primary` \| `outline` \| `danger` \| `ghost`; `size`: `sm` \| `md` \| `lg` | CVA-styled action button, defaults to `type="button"` |
| `Card` | `HTMLAttributes<HTMLDivElement>` | Standard bordered rounded-xl card (used on auth & users pages) |
| `Field` | `label`, `error`, forwarded `ref` + input attrs | Auto-generated `useId()` label/input link, `aria-invalid`, `aria-describedby`, inline `role="alert"` |
| `Alert` | `kind`: `error` \| `success` \| `info` | Uses `role="alert"` for errors, `role="status"` otherwise |
| `Overlay` | `open`, `onClose`, `title`, `side` (drawer vs modal) | `role="dialog"`, `aria-modal="true"`, Escape closes, backdrop click closes, moves focus in & restores previous focus on close |
| `SeverityBadge` | `severity` | Pill with colored indicator dot + capitalized text |
| `StatusPill` | `status` | Pill with semantic status dot + humanized label (`_` → space) |
| `SyntheticBadge` | — | Amber outlined `SYNTHETIC` provenance pill |
| `RiskMeter` | `score` (0–100), `level` | 20 skewed segmented ticks with violet-to-pink fill + numeric tooltip |
| `Loading`, `ErrorState`, `EmptyState`, `PageHeader` | `what`, `title`, `hint`, `children` | Consistent async state views across all pages |

### Domain & Visualization Components
- **Access gating:** `PermissionGate` (`src/components/PermissionGate.tsx`) conditionally renders UI actions when `hasPermission(user, code)` is true.
- **Custom SVG Visualizations (zero charting overhead on Dashboard):**
  - `PostureHero` — 200×200 radial risk ring with 40 tick marks, glow filter, segmented open-alert severity bar, and agent coverage bar.
  - `Gauge` — Reusable 270° arc gauge for CPU / Memory / Disk utilization.
  - `Sparkline` — Fluid polyline + translucent area fill for CPU trend, network RX delta (KB/sample), and 24h hourly alert volume.
  - `AlertsBySeverity` — Interactive 24-column stacked bar chart with hover tooltip breakdown.
  - `CategoryOrbit` — Concentric ellipse SVG bubble plot placing up to 9 threat categories sized proportionally to alert count.
  - `StatusTicks` — 80-tick proportional status distribution bar with legend.
  - `HourStrip` — 24-cell pink heat strip showing hourly alert intensity.
  - `DomainIntelligence` → `FlowMap` — Bipartite cubic-Bézier SVG diagram connecting up to 6 top processes to 8 domains, line width scaled by sighting count, amber stroke for flagged destinations, clickable nodes opening a detail drawer.
- **Recharts Visualization (code-split):**
  - `DeviceDetailPage` renders a responsive `LineChart` (CPU violet, RAM pink, Disk amber) over `[0, 100]%` with interactive tooltip and legend.

---

## 7. State Management, Data Fetching & Real-Time Updates

### State Split
| Concern | Mechanism | Details |
|---|---|---|
| Auth session | Zustand (`useAuth`) | Stores `{ status: 'loading' \| 'authenticated' \| 'anonymous', user, accessToken }` **in memory only** |
| Server data | TanStack Query | Global config: `staleTime: 15_000`, `refetchOnWindowFocus: false`, retries disabled for HTTP 4xx (`n < 2` for 5xx/network) |
| View / filter state | React `useState` + `useSearchParams` | Filters, sort order, pagination page, open drawer ID (`?open=<alertId>`) |

### Query Keys & Polling Fallback
| Query Key | Endpoint | Polling Interval |
|---|---|---|
| `['dashboard']` | `GET /dashboard/summary` | `20 s` |
| `['dashboard', 'domains', hours]` | `GET /dashboard/domains?hours={1\|24\|168}` | `30 s` |
| `['devices', 'dash']` | `GET /devices?page_size=50` | `15 s` |
| `['devices', q, page]` | `GET /devices?page={p}&page_size=15&q={q}` | `15 s` |
| `['device', id]` | `GET /devices/{id}` | `10 s` |
| `['alerts', qs]` | `GET /alerts?{qs}` | `15 s` |
| `['alert', id]` | `GET /alerts/{id}` | On drawer open / mutation |
| `['alert-timeline', id]` | `GET /alerts/{id}/timeline` | On drawer open / mutation |
| `['usb', status]` | `GET /usb/devices?page_size=50&status={s}` | `15 s` |
| `['users', status, page]` | `GET /users?page={p}&page_size=10&status={s}` | Manual invalidation |
| `['audit', page]` | `GET /audit-logs?page={p}&page_size=20` | Manual pagination |

### Real-Time WebSocket Hub (`src/hooks/useLiveUpdates.ts`)
- Enabled when authenticated and the user holds `alerts:read` or `devices:read`.
- Connects to `ws(s)://<host>/api/v1/ws/alerts`.
- **Token-in-first-message:** On `open`, sends `{ "token": "<accessToken>" }` as the first JSON frame (never passed in the query string, preventing URL/proxy log leaks).
- Upon `{ "type": "ready" }`, flips status to `Live` and resets reconnect backoff.
- On any subsequent event, invalidates `['dashboard']`, `['alerts']`, `['devices']`, and `['device']` so views refresh immediately.
- On close, flips status to `Polling` and reconnects with exponential backoff capped at `30 s` (`min(30_000, 1000 * 2 ** attempt)`).

---

## 8. API Client & Security Design

### `src/services/api.ts`
- Base URL: `import.meta.env.VITE_API_BASE ?? '/api/v1'`.
- Always sends `credentials: 'include'` (for the `HttpOnly` refresh cookie).
- Sends `X-Requested-With: CyberShield-Web` CSRF header on cookie-authenticated endpoints (`/auth/refresh`, `/auth/logout`).
- **Single-flight refresh rotation:** If multiple concurrent requests return `401`, they share a single in-flight `refreshSession()` promise so rotating refresh tokens are never raced (which would trigger server-side reuse revocation). If refresh succeeds, the original request retries once (`retry: false`); otherwise the store clears and the router redirects to `/login`.
- **Error normalization:** Parses `{ error: { code, message, request_id, details } }` into `ApiError`.

### Security Controls
| Control | Implementation |
|---|---|
| No persisted tokens | `useAuth` keeps `accessToken` in JS memory only (verified in `auth.test.tsx`) |
| Silent session restore | `restoreSession()` called once in `main.tsx` via `HttpOnly` refresh cookie |
| Password reset token hygiene | `ResetPasswordPage` reads `?token=` once, then removes it via `window.history.replaceState` |
| Referrer suppression | `<meta name="referrer" content="no-referrer" />` in `index.html` + `Referrer-Policy: no-referrer` in nginx |
| Production HTTP headers | [deployment-nginx.conf](../frontend/deployment-nginx.conf) enforces `CSP` (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `server_tokens off` |
| Safe rendering (XSS) | Evidence key/value pairs and API fields are rendered strictly as React text nodes (no `dangerouslySetInnerHTML`), verified with `<img src=x onerror=...>` test in `pages.test.tsx` |
| External links | MITRE ATT&CK links use `target="_blank" rel="noopener noreferrer"` |
| Password policy mirror | `schemas.ts` validates 12–128 chars and ≥3 of lowercase/uppercase/digit/symbol client-side (server remains authoritative) |
| Production build hygiene | `build.sourcemap: false` in `vite.config.ts` |

---

## 9. Feature Pages & Workflows

### Dashboard (`DashboardPage.tsx`)
Composed top-to-bottom from modular panels:
1. **Hero & KPI Grid** — `PostureHero` (3 cols) + 6 KPI stat cards (Registered, Online, Offline, Open alerts, Critical open, Resolved 14d) + 24h `HourStrip`.
2. **Action List** — `ActionList` highlights critical open alerts, unacknowledged new alerts, offline devices, and disk/RAM ≥90% (up to 9 clickable cards).
3. **Live Device Spotlight** — Optional device dropdown (prefers first non-synthetic active device), `DevicePulse`, `TopProcesses`, `NetworkActivity`, and `DeviceProfile` + USB history.
4. **Domain Intelligence** — Time window (`1h`, `24h`, `7d`), search (domain/host/IP/process), `Flagged only` toggle, totals bar, clickable SVG `FlowMap`, table (expandable beyond 12 rows), and slide-over detail drawer.
5. **Threat Analytics** — `AlertsBySeverity`, `CategoryOrbit`, `StatusTicks`.
6. **Feed & Coverage** — `ActivityFeed`, `MitreCoverage`, and 24h total `Sparkline`.
7. **Tables Row** — Recent security alerts table (links to `/alerts?open=<id>`) + Top risk devices list with `RiskMeter`.

### Threat Center & Alert Workflow (`AlertsPage.tsx`, `AlertDrawer.tsx`)
- Filters: search text, severity, status (default `open`), category (`usb`, `process`, `network`, `resource`), sort order (`-created_at`, `created_at`, `-severity`, `severity`), pagination (`15/page`).
- Clicking any row opens `AlertDrawer` via URL parameter (`?open=<id>`).
- **Workflow transitions** (server-enforced, mirrored in `NEXT`):

```mermaid
stateDiagram-v2
  new --> acknowledged
  new --> false_positive
  acknowledged --> investigating
  acknowledged --> resolved
  acknowledged --> false_positive
  investigating --> resolved
  investigating --> false_positive
  resolved --> investigating
  false_positive --> investigating
```

- Actions gated by `alerts:manage`: status change with optional comment, self-assign (`Assign to me`), and free-text investigation note (up to 2,000 chars).
- Evidence viewer displays `Record<string, unknown>` safely as `<dl>` rows.

### Devices (`DevicesPage.tsx`, `DeviceDetailPage.tsx`)
- Fleet table with hostname search, pagination (`15/page`), online/offline/revoked pills, CPU/RAM/Disk percentages, `RiskMeter`, open alerts count, and last seen time.
- **Add device modal (`devices:manage`):** Creates a 60-minute single-use enrollment token (`POST /devices/enrollment-tokens`) and prints copyable PowerShell enrollment & run commands referencing `window.location.origin`.
- **Device detail page (lazy-loaded):** Summary metadata cards, Recharts resource chart, security posture card, tabbed panels (`Processes`, `Network`, `USB`, `Alerts`), and permanent `Revoke device` confirmation overlay (`POST /devices/{id}/revoke`).

### USB Approvals (`UsbPage.tsx`)
- Lists removable USB storage devices with status filter (`unapproved`, `approved`, `blocked`).
- Displays explicit banner clarifying that policy decisions raise/suppress alerts and do not block hardware at the OS level.
- Actions (`usb:approve`): `Approve`, `Block`, `Reset` (`POST /usb/devices/{id}/decision`).

### Users (`UsersPage.tsx`)
- Filterable user list (`pending` by default, plus `active`, `inactive`, `rejected`), paginated (`10/page`).
- Actions (`users:manage`): `Approve` (assigns `employee` role), `Reject`, `Deactivate` (hidden for self), `Activate`.

### Audit Logs (`AuditPage.tsx`)
- Read-only paginated table (`20/page`) showing timestamp, monospace action code, entity type, JSON details (with full title tooltip), and IP address.

---

## 10. Data Types & Contracts

Core interfaces in [frontend/src/types/api.ts](../frontend/src/types/api.ts):

- **Identity:** `RoleName` (`super_admin` | `security_admin` | `employee`), `UserStatus`, `User`, `TokenResponse`
- **Common envelopes:** `Page<T>`, `ApiErrorBody`
- **Telemetry & Fleet:** `Device`, `Metric`, `ProcessRow`, `ConnectionRow`, `UsbEventRow`, `DeviceDetail`
- **Alerts & Investigation:** `Severity`, `AlertStatus`, `Alert`, `AlertNote`
- **Policy & Audit:** `UsbDevice`, `AuditLog`
- **Analytics:** `DomainRow`, `DomainReport`, `DashboardSummary`

---

## 11. Accessibility & UX Standards

- **Keyboard & Focus:** `Overlay` moves focus inside the dialog on open, handles `Escape`, and restores focus to the triggering element on close. Global `:focus-visible` uses a 2 px violet outline.
- **Screen Readers:** Live status dot uses `role="status"` + `aria-live="polite"`; loading indicators use `role="status"`; errors use `role="alert"`; SVG charts/gauges include `role="img"` + descriptive `aria-label`; tabs implement `role="tablist"`, `role="tab"`, `aria-selected`, and `role="tabpanel"`.
- **Non-color encoding:** Every severity badge and status pill pairs its color dot with text.
- **Responsive layout:** Mobile-friendly horizontal-scroll tables (`min-w-[640px]` to `820px`), responsive CSS grids (`sm:`, `lg:`, `xl:`), and header navigation that wraps below the logo on smaller viewports.

---

## 12. Testing Strategy & Current Verification

Per [PROGRESS.md](PROGRESS.md) and test files under `frontend/tests/`:

| Test File | Coverage |
|---|---|
| [tests/auth.test.tsx](../frontend/tests/auth.test.tsx) | Password & reset Zod schemas, `LoginPage` client validation, server error handling, in-memory-only token storage assertion (`localStorage + sessionStorage === 0`), `ProtectedRoute` redirect & permission checks |
| [tests/pages.test.tsx](../frontend/tests/pages.test.tsx) | `DashboardPage` honest empty states, live metrics + domain drawer interaction, employee no-fetch guard; `AlertDrawer` valid workflow transitions, XSS escaping of evidence, status POST, read-only hiding; `DevicesPage` empty state & enrollment command generation |

### Verified Status & Known Gaps
- Typecheck (`tsc -b`), production build (`vite build`), `npm audit`, and unit/component tests pass (see [PROGRESS.md](PROGRESS.md)).
- Main JS bundle is ~554 kB (Recharts page is already split out; additional route splitting is optional).
- Playwright E2E tests and automated browser visual checks are not yet added.
- Light-mode tokens are defined in `src/index.css` (`html.light`), but no UI theme toggle switch is implemented yet.

---

## 13. Implemented vs. Planned Modules

Cross-referenced with the page map in [UI_UX_GUIDELINES.md](UI_UX_GUIDELINES.md):

| Status | Modules / Pages |
|---|---|
| **Implemented** | Login, Request access, Forgot password, Reset password, Unauthorized, Not found, Dashboard (with live device pulse, processes, network, domain intelligence, MITRE coverage, action list), Devices, Device details (charts + tabs + revoke), Threat center, Alert investigation drawer, USB approvals, Users, Audit logs |
| **Placeholder / Partial** | Header Notifications button (disabled, "coming soon"), Employee dashboard view (info banner only), Light mode toggle (CSS tokens present, no toggle UI) |
| **Planned (future phases)** | Incident details, Malware scanner, Data leakage, Ransomware, Phishing scanner, Email security, Insider threat, AI assistant, ML performance, Reports, Policies, Organizations, Profile, Settings, Employee self-service views (My device, Report incident, USB request), Playwright E2E |
