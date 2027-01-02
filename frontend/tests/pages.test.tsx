import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AlertDrawer } from '@/features/alerts/AlertDrawer'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { DevicesPage } from '@/features/devices/DevicesPage'
import { useAuth } from '@/stores/auth'
import type { Alert, DashboardSummary, User } from '@/types/api'

const admin: User = {
  id: 'u1', organization_id: 'o', organization_name: 'Org', email: 'a@b.com', full_name: 'Ada Admin', status: 'active', role: 'security_admin',
  permissions: ['alerts:read', 'alerts:manage', 'devices:read', 'devices:manage'], last_login_at: null, created_at: '2026-01-01T00:00:00Z',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const wrap = (ui: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>
)
const summary = (over: Partial<DashboardSummary> = {}): DashboardSummary => ({
  devices: { total: 0, online: 0, offline: 0 },
  alerts: { open: 0, critical_open: 0, resolved: 0, by_status: { new: 0, acknowledged: 0, investigating: 0, resolved: 0, false_positive: 0 }, by_category: {}, by_severity_open: {} },
  alerts_by_hour: Array.from({ length: 24 }, (_, i) => ({ hour: new Date(2026, 0, 1, i).toISOString(), low: 0, medium: 0, high: 0, critical: 0 })),
  highest_device_risk: { score: 0, level: 'low' }, top_risk_devices: [], recent_alerts: [], ...over,
})
const noDomains = { window_hours: 24, lookups_enabled: true, totals: { domains: 0, public_ips: 0, unnamed_ips: 0, local_addresses: 0, flagged: 0 }, domains: [] }
const alert = (status: Alert['status']): Alert => ({
  id: 'a1', device_id: 'd1', device_hostname: 'PC-01', category: 'usb', source: 'rule', rule_id: 'USB-001', title: 'Unapproved USB device connected',
  description: 'desc', severity: 'high', score: null, evidence: { vendor_id: '0951', note: '<img src=x onerror=alert(1)>' }, recommendations: ['Ask the user'],
  mitre: ['T1091'], status, assigned_to: null, is_synthetic: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
})

beforeEach(() => useAuth.setState({ status: 'authenticated', user: admin, accessToken: 't' }))
afterEach(() => vi.restoreAllMocks())

describe('DashboardPage', () => {
  it('shows honest empty states (no fake data) when nothing has been reported', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => json(String(url).includes('/dashboard/domains') ? noDomains : String(url).includes('/dashboard/summary') ? summary() : { items: [], total: 0, page: 1, page_size: 100 }))
    render(wrap(<DashboardPage />))
    expect(await screen.findByText(/No devices are reporting yet/)).toBeInTheDocument()
    expect(screen.getByText('No alerts in the last 24 hours')).toBeInTheDocument()
    expect(screen.queryByText(/DEMO/i)).not.toBeInTheDocument()
  })

  it('renders live numbers, recent alerts and the live device panel from the API', async () => {
    const dev = { id: 'd1', hostname: 'MY-PC', os_info: 'Windows 11', agent_version: '0.1.0', ip_address: '10.0.0.5', status: 'active', is_synthetic: false, device_group: '', registered_at: '2026-01-01T00:00:00Z', last_heartbeat_at: new Date().toISOString(), online: true, risk_score: 10, risk_level: 'low', open_alerts: 1, cpu_percent: 42, ram_percent: 61, disk_percent: 22 }
    const metrics = [1, 2, 3].map((i) => ({ ts: new Date(i * 1000).toISOString(), cpu_percent: 10 * i, ram_percent: 50, disk_percent: 22, net_bytes_sent: i * 100, net_bytes_recv: i * 1000 }))
    const procs = [{ pid: 4, ppid: 1, name: 'chrome.exe', exe_path: 'C:\\x\\chrome.exe', cpu_percent: 12, memory_percent: 3, started_at: null }]
    const conns = [{ ts: '2026-01-01T00:00:00Z', pid: 4, process_name: 'chrome.exe', proto: 'tcp', local_addr: '127.0.0.1', local_port: 1, remote_addr: '1.2.3.4', remote_port: 443, state: 'ESTABLISHED' }]
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url)
      if (u.includes('/dashboard/domains')) return json({ ...noDomains, totals: { ...noDomains.totals, domains: 1 }, domains: [{ domain: 'example.com', kind: 'domain', verified: true, ips: ['1.2.3.4'], hosts: ['a.example.com'], ports: [443], flags: [], processes: [{ name: 'chrome.exe', sightings: 2 }], devices: [{ id: 'd1', hostname: 'MY-PC' }], sightings: 2, first_seen: '2026-01-01T00:00:00Z', last_seen: '2026-01-01T00:00:00Z' }] })
      if (u.includes('/dashboard/summary')) return json(summary({ devices: { total: 3, online: 2, offline: 1 }, recent_alerts: [alert('new')], alerts: { ...summary().alerts, open: 1, by_category: { usb: 1 } } }))
      if (u.includes('/devices/d1')) return json({ device: dev, metrics, processes: procs, connections: conns, usb_events: [], alerts: [] })
      if (u.includes('/alerts?')) return json({ items: [alert('new')], total: 1, page: 1, page_size: 100 })
      return json({ items: [dev], total: 1, page: 1, page_size: 100 })
    })
    render(wrap(<DashboardPage />))
    expect((await screen.findAllByText('Unapproved USB device connected')).length).toBeGreaterThan(0)
    expect(screen.getByText('Total Endpoints').previousSibling).toHaveTextContent('3')
    expect((await screen.findAllByText(/MY-PC/)).length).toBeGreaterThan(0)
    expect(await screen.findAllByText(/chrome\.exe/)).not.toHaveLength(0)
    expect(screen.getByRole('img', { name: /Highest device risk 0 of 100/ })).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'example.com' }))
    expect(screen.getByRole('dialog', { name: 'example.com' })).toHaveTextContent('a.example.com')
  })

  it('employees without alerts:read get a message and trigger no API call', () => {
    useAuth.setState({ user: { ...admin, permissions: [] } })
    const spy = vi.spyOn(globalThis, 'fetch')
    render(wrap(<DashboardPage />))
    expect(screen.getByText(/Signed in as an employee/)).toBeInTheDocument()
    expect(spy).not.toHaveBeenCalled()
  })
})

describe('AlertDrawer', () => {
  it('offers only valid next steps and escapes evidence content', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => (String(url).includes('timeline') ? json([]) : json(alert('new'))))
    render(wrap(<AlertDrawer id="a1" onClose={() => {}} onChanged={() => {}} />))
    expect(await screen.findByRole('button', { name: 'Acknowledge' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark resolved' })).not.toBeInTheDocument() // new -> resolved is not allowed
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument() // rendered as text, not HTML
    expect(document.querySelector('img')).toBeNull()
  })

  it('posts a status change', async () => {
    const calls: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      calls.push(`${init?.method ?? 'GET'} ${String(url)}`)
      return String(url).includes('timeline') ? json([]) : json(alert('new'))
    })
    render(wrap(<AlertDrawer id="a1" onClose={() => {}} onChanged={() => {}} />))
    await userEvent.click(await screen.findByRole('button', { name: 'Acknowledge' }))
    await waitFor(() => expect(calls).toContain('POST /api/v1/alerts/a1/status'))
  })

  it('hides management actions from read-only users', async () => {
    useAuth.setState({ user: { ...admin, permissions: ['alerts:read'] } })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => (String(url).includes('timeline') ? json([]) : json(alert('new'))))
    render(wrap(<AlertDrawer id="a1" onClose={() => {}} onChanged={() => {}} />))
    await screen.findByText('Unapproved USB device connected')
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument()
  })
})

describe('DevicesPage', () => {
  it('shows an empty state with guidance and the add-device action for admins', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ items: [], total: 0, page: 1, page_size: 15 }))
    render(wrap(<DevicesPage />))
    expect(await screen.findByText('No devices registered')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add device/ })).toBeInTheDocument()
  })

  it('generates a one-time enrollment command', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) =>
      init?.method === 'POST' ? json({ token: 'TOKEN-ABC', expires_at: '2026-01-01T00:00:00Z' }, 201) : json({ items: [], total: 0, page: 1, page_size: 15 }))
    render(wrap(<DevicesPage />))
    await userEvent.click(await screen.findByRole('button', { name: /Add device/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Generate token' }))
    expect(await screen.findByText(/main\.py enroll --server .* --token TOKEN-ABC/)).toBeInTheDocument()
  })
})
