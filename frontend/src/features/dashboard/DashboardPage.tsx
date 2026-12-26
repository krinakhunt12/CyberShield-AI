import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Activity, AlertTriangle, CheckCircle2, Monitor, ShieldAlert, WifiOff } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Alert } from '@/components/ui/alert'
import { RiskMeter, SeverityBadge, StatusPill, SyntheticBadge } from '@/components/ui/badges'
import { EmptyState, ErrorState, Loading } from '@/components/ui/states'
import { api } from '@/services/api'
import { hasPermission, useAuth } from '@/stores/auth'
import type { DashboardSummary, Device, DeviceDetail, Page } from '@/types/api'
import { timeAgo } from '@/utils/format'
import { AlertsBySeverity, CategoryOrbit, StatusTicks } from './Cards'
import { DomainIntelligence } from './Domains'
import { ActionList, DeviceProfile } from './Insights'
import { ActivityFeed, DevicePulse, HourStrip, MitreCoverage, NetworkActivity, PostureHero, Sparkline, TopProcesses } from './Widgets'

function Stat({ icon: Icon, label, value, accent }: { icon: typeof Activity; label: string; value: string | number; accent: string }) {
  return (
    <div className="glass flex items-center gap-4 p-4">
      <span className="grid size-11 place-items-center rounded-xl" style={{ background: `${accent}22`, color: accent }}><Icon size={20} aria-hidden /></span>
      <div><div className="text-2xl font-semibold leading-none">{value}</div><div className="mt-1 text-xs text-muted">{label}</div></div>
    </div>
  )
}

export function DashboardPage() {
  const user = useAuth((s) => s.user)
  const allowed = hasPermission(user, 'alerts:read')
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => api<DashboardSummary>('/dashboard/summary'), enabled: allowed, refetchInterval: 20_000 })

  const fleet = useQuery({ queryKey: ['devices', 'dash'], queryFn: () => api<Page<Device>>('/devices?page_size=50'), enabled: allowed && hasPermission(user, 'devices:read'), refetchInterval: 15_000 })
  const devices = fleet.data?.items ?? []
  const [picked, setPicked] = useState<string | null>(null)
  const focus = devices.find((d) => d.id === picked) ?? devices.find((d) => !d.is_synthetic && d.status === 'active') ?? devices[0]
  const detail = useQuery({ queryKey: ['device', focus?.id], queryFn: () => api<DeviceDetail>(`/devices/${focus?.id}`), enabled: !!focus, refetchInterval: 10_000 })

  if (!allowed) {
    return <Alert kind="info">Signed in as an employee. Personal device status and security recommendations arrive in a later phase.</Alert>
  }
  if (q.isPending) return <Loading what="dashboard" />
  if (q.isError) return <ErrorState what="dashboard" />
  const s = q.data

  return (
    <div className="space-y-5">
      {s.devices.total === 0 && (
        <Alert kind="info">
          No devices are reporting yet. <Link className="underline" to="/devices">Add a device</Link> to install the agent and see live data here.
        </Alert>
      )}
      <div className="grid gap-5 xl:grid-cols-5">
        <div className="xl:col-span-3"><PostureHero s={s} /></div>
        <div className="grid grid-cols-2 gap-4 xl:col-span-2">
          <Stat icon={Monitor} label="Registered devices" value={s.devices.total} accent="#8b5cf6" />
          <Stat icon={Activity} label="Online now" value={s.devices.online} accent="#22c55e" />
          <Stat icon={WifiOff} label="Offline" value={s.devices.offline} accent="#94a3b8" />
          <Stat icon={AlertTriangle} label="Open alerts" value={s.alerts.open} accent="#f59e0b" />
          <Stat icon={ShieldAlert} label="Critical open" value={s.alerts.critical_open} accent="#ef4444" />
          <Stat icon={CheckCircle2} label="Resolved (14 d)" value={s.alerts.resolved} accent="#22c55e" />
          <div className="glass col-span-2 p-4"><div className="mb-2 text-xs text-muted">Alert volume, last 24 h</div><HourStrip data={s.alerts_by_hour} /></div>
        </div>
      </div>

      <ActionList s={s} devices={devices} />

      {focus && (
        <>
          {devices.length > 1 && (
            <label className="flex items-center gap-2 text-sm text-muted">Inspect device
              <select value={focus.id} onChange={(e) => setPicked(e.target.value)} className="h-9 rounded-lg border border-border bg-card px-2 text-fg">
                {devices.map((d) => <option key={d.id} value={d.id}>{d.hostname}{d.is_synthetic ? ' (synthetic)' : ''}</option>)}
              </select>
            </label>
          )}
          <div className="grid gap-5 lg:grid-cols-3">
            <DevicePulse device={focus} metrics={detail.data?.metrics ?? []} />
            <TopProcesses processes={detail.data?.processes ?? []} />
            <NetworkActivity connections={detail.data?.connections ?? []} />
          </div>
          <DeviceProfile device={focus} usb={detail.data?.usb_events ?? []} />
        </>
      )}

      {hasPermission(user, 'devices:read') && <DomainIntelligence />}

      <div className="grid gap-5 lg:grid-cols-3">
        <AlertsBySeverity data={s.alerts_by_hour} />
        <CategoryOrbit data={s.alerts.by_category} />
        <StatusTicks by={s.alerts.by_status} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <ActivityFeed alerts={s.recent_alerts} />
        <MitreCoverage alerts={s.recent_alerts} />
        <section className="glass p-6">
          <h2 className="mb-4 text-xl font-medium">Hourly trend</h2>
          <Sparkline values={s.alerts_by_hour.map((h) => h.low + h.medium + h.high + h.critical)} color="#ec4899" height={90} label="Total alerts per hour" />
          <p className="mt-3 text-xs text-muted">Total alerts per hour over the last 24 hours.</p>
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <section className="glass overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between p-6"><h2 className="text-xl font-medium">Recent security alerts</h2><Link to="/alerts" className="text-sm text-violet hover:underline">View all</Link></div>
          {s.recent_alerts.length === 0 ? <EmptyState title="No alerts yet" hint="Detections from your devices will be listed here in real time." /> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-black/30 text-muted"><tr>{['Title', 'Device', 'Severity', 'When', 'Status'].map((h) => <th key={h} className="px-5 py-3 font-normal">{h}</th>)}</tr></thead>
              <tbody>{s.recent_alerts.map((a) => (
                <tr key={a.id} className="border-t border-border hover:bg-white/[0.02]">
                  <td className="max-w-72 truncate px-5 py-3"><Link to={`/alerts?open=${a.id}`} className="hover:underline" title={a.title}>{a.title}</Link></td>
                  <td className="px-5 py-3 text-muted">{a.device_hostname ?? '—'} {a.is_synthetic && <SyntheticBadge />}</td>
                  <td className="px-5 py-3"><SeverityBadge severity={a.severity} /></td>
                  <td className="px-5 py-3 text-muted">{timeAgo(a.created_at)}</td>
                  <td className="px-5 py-3"><StatusPill status={a.status} /></td>
                </tr>))}</tbody>
            </table></div>
          )}
        </section>
        <section className="glass p-6">
          <h2 className="mb-4 text-xl font-medium">Top risk devices</h2>
          {s.top_risk_devices.length === 0 ? <p className="text-sm text-muted">No devices yet.</p> : (
            <ul className="space-y-4">{s.top_risk_devices.map((d) => (
              <li key={d.id}>
                <div className="mb-1 flex items-center justify-between text-sm"><Link to={`/devices/${d.id}`} className="font-medium hover:underline">{d.hostname}</Link><StatusPill status={d.online ? 'online' : 'offline'} /></div>
                <RiskMeter score={d.risk_score} level={d.risk_level} />
              </li>))}
            </ul>
          )}
          <p className="mt-5 text-xs text-muted">Risk = capped sum of open-alert weights (critical 40, high 25, medium 10, low 3). A heuristic, not a probability.</p>
        </section>
      </div>
    </div>
  )
}
