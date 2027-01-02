export type RoleName = 'super_admin' | 'security_admin' | 'employee'
export type UserStatus = 'pending' | 'active' | 'inactive' | 'rejected'

export interface User {
  id: string
  organization_id: string
  organization_name: string | null
  email: string
  full_name: string
  status: UserStatus
  role: RoleName | null
  permissions: string[]
  last_login_at: string | null
  created_at: string
}

export interface TokenResponse {
  access_token: string
  token_type: 'bearer'
  expires_in: number
  user: User
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface ApiErrorBody {
  error: { code: string; message: string; request_id: string; details: { field: string; message: string }[] }
}

export type Severity = 'low' | 'medium' | 'high' | 'critical'
export type AlertStatus = 'new' | 'acknowledged' | 'investigating' | 'resolved' | 'false_positive'

export interface Device {
  id: string
  hostname: string
  os_info: string
  agent_version: string
  ip_address: string
  status: 'active' | 'revoked'
  is_synthetic: boolean
  device_group: string
  registered_at: string
  last_heartbeat_at: string | null
  online: boolean
  risk_score: number
  risk_level: 'low' | 'moderate' | 'high' | 'critical'
  open_alerts: number
  cpu_percent: number | null
  ram_percent: number | null
  disk_percent: number | null
}

export interface Metric { ts: string; cpu_percent: number; ram_percent: number; disk_percent: number; net_bytes_sent: number; net_bytes_recv: number }
export interface ProcessRow { pid: number; ppid: number | null; name: string; exe_path: string | null; cpu_percent: number; memory_percent: number; started_at: string | null }
export interface ConnectionRow { ts: string; pid: number | null; process_name: string | null; proto: string; local_addr: string; local_port: number; remote_addr: string | null; remote_port: number | null; state: string }
export interface UsbEventRow { ts: string; event: string; vendor_id: string; product_id: string; serial: string; name: string; usb_status: string }

export interface Alert {
  id: string
  device_id: string | null
  device_hostname: string | null
  category: string
  source: string
  rule_id: string
  title: string
  description: string
  severity: Severity
  score: number | null
  evidence: Record<string, unknown>
  recommendations: string[]
  mitre: string[]
  status: AlertStatus
  assigned_to: string | null
  is_synthetic: boolean
  created_at: string
  updated_at: string
}

export interface AlertNote { id: string; author_id: string | null; author_name: string | null; kind: 'note' | 'status' | 'assign'; body: string; created_at: string }

export interface DeviceDetail {
  device: Device
  metrics: Metric[]
  processes: ProcessRow[]
  connections: ConnectionRow[]
  usb_events: UsbEventRow[]
  alerts: Alert[]
}

export interface UsbDevice { id: string; vendor_id: string; product_id: string; serial: string; name: string; status: 'unapproved' | 'approved' | 'blocked'; first_seen_at: string; decided_at: string | null }

export interface AuditLog { id: string; actor_user_id: string | null; action: string; entity_type: string; entity_id: string; details: Record<string, unknown>; ip: string; created_at: string }

export interface DomainRow {
  domain: string; kind: 'domain' | 'ip'; verified: boolean; ips: string[]; hosts: string[]; ports: number[]; flags: string[]
  processes: { name: string; sightings: number }[]; devices: { id: string; hostname: string }[]
  sightings: number; first_seen: string; last_seen: string
}
export interface DomainReport {
  window_hours: number; lookups_enabled: boolean
  totals: { domains: number; public_ips: number; unnamed_ips: number; local_addresses: number; flagged: number }
  domains: DomainRow[]
}

export interface DashboardSummary {
  devices: { total: number; online: number; offline: number }
  alerts: {
    open: number; critical_open: number; resolved: number
    by_status: Record<AlertStatus, number>
    by_category: Record<string, number>
    by_severity_open: Record<string, number>
  }
  alerts_by_hour: ({ hour: string } & Record<Severity, number>)[]
  highest_device_risk: { score: number; level: string }
  top_risk_devices: Device[]
  recent_alerts: Alert[]
}

export interface Counted { name: string; count: number }
export interface NetworkOverview {
  devices_reporting: number; last_snapshot: string | null; total: number; established: number
  listening_total: number; exposed: number; remote_hosts: number
  by_state: Counted[]; by_process: Counted[]; by_remote_port: Counted[]; by_remote_host: Counted[]
  listening: { device_id: string; hostname: string; proto: string; port: number; address: string; process: string | null; exposed: boolean }[]
}
export interface NetworkConnection extends ConnectionRow { id: string; device_id: string; hostname: string }

export interface IntelligenceSummary {
  days: number; total: number; previous_total: number; open: number
  daily: ({ date: string } & Record<Severity, number>)[]
  by_category: Record<string, number>; by_severity: Record<string, number>; by_status: Record<string, number>
  rules: { id: string; category: string; name: string; mitre: string[]; count: number }[]
  techniques: { id: string; count: number }[]
  top_devices: { id: string; hostname: string; open_alerts: number }[]
}

export interface Inventory {
  os?: { name: string; version: string; build: string; architecture: string; boot_time: string | null }
  hardware?: { manufacturer: string; model: string; bios_version: string; cpu_model: string; cpu_cores: number | null; cpu_threads: number | null; cpu_mhz: number | null; ram_total_bytes: number; swap_total_bytes: number; battery_percent: number | null; on_ac_power: boolean | null }
  disks?: { mount: string; filesystem: string; total_bytes: number; used_bytes: number; removable: boolean }[]
  adapters?: { name: string; up: boolean; speed_mbps: number; mac: string; addresses: string[] }[]
  users?: { name: string; started: string | null }[]
  software?: { name: string; version: string; publisher: string }[]
}
export interface InventoryReport {
  collected_at: string | null
  inventory: Inventory | null
  checks: { key: string; label: string; status: 'pass' | 'fail' | 'unknown' }[]
}

export interface PlatformSettings {
  app_name: string; environment: string; online_threshold_seconds: number; agent_heartbeat_seconds: number
  agent_telemetry_seconds: number; telemetry_retention_days: number; alert_dedupe_minutes: number; domain_lookup: boolean
  password_min_length: number; max_failed_logins: number; lockout_minutes: number; access_token_minutes: number; email_configured: boolean
}
