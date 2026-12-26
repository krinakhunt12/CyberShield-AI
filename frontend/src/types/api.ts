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
