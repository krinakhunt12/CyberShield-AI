import { Link } from 'react-router-dom'
import { EmptyState } from '@/components/ui/states'
import { StatusPill } from '@/components/ui/badges'
import type { DashboardSummary, Device, UsbEventRow } from '@/types/api'
import { fmtDate, timeAgo } from '@/utils/format'
import { Card } from './Cards'

/** Plain rules over data already loaded: what to look at first. */
export function ActionList({ s, devices }: { s: DashboardSummary; devices: Device[] }) {
  const items: { text: string; to: string; color: string }[] = []
  if (s.alerts.critical_open) items.push({ text: `${s.alerts.critical_open} critical alert(s) still open`, to: '/alerts', color: '#ef4444' })
  if (s.alerts.by_status.new) items.push({ text: `${s.alerts.by_status.new} new alert(s) waiting for acknowledgement`, to: '/alerts', color: '#f59e0b' })
  for (const d of devices.filter((d) => d.status === 'active')) {
    if (!d.online) items.push({ text: `${d.hostname} is offline (last heartbeat ${timeAgo(d.last_heartbeat_at)})`, to: `/devices/${d.id}`, color: '#94a3b8' })
    if ((d.disk_percent ?? 0) >= 90) items.push({ text: `${d.hostname} disk is ${d.disk_percent?.toFixed(0)}% full`, to: `/devices/${d.id}`, color: '#f5b544' })
    if ((d.ram_percent ?? 0) >= 90) items.push({ text: `${d.hostname} memory is at ${d.ram_percent?.toFixed(0)}%`, to: `/devices/${d.id}`, color: '#f5b544' })
  }
  if (items.length === 0) return null
  return (
    <section className="glass p-5" aria-labelledby="attention-h">
      <h2 id="attention-h" className="mb-3 text-lg font-medium">Needs your attention <span className="text-sm text-muted">({items.length})</span></h2>
      <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{items.slice(0, 9).map((i) => (
        <li key={i.text}><Link to={i.to} className="block rounded-xl border-l-4 bg-white/5 px-4 py-3 text-sm hover:bg-white/10" style={{ borderColor: i.color }}>{i.text}</Link></li>))}
      </ul>
    </section>
  )
}

export function DeviceProfile({ device, usb }: { device: Device; usb: UsbEventRow[] }) {
  const facts: [string, string][] = [
    ['Operating system', device.os_info || '—'], ['IP address', device.ip_address || '—'], ['Agent version', device.agent_version || '—'],
    ['Group', device.device_group || 'Not set'], ['Registered', fmtDate(device.registered_at)], ['Last heartbeat', timeAgo(device.last_heartbeat_at)],
    ['Open alerts', String(device.open_alerts)], ['Risk', `${device.risk_score}/100 (${device.risk_level})`],
  ]
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Device profile" sub={device.hostname}>
        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">{facts.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="break-words">{v}</dd></div>)}</dl>
      </Card>
      <Card title="USB history" sub="this device">
        {usb.length === 0 ? <EmptyState title="No USB storage events" /> : (
          <ul className="space-y-3 text-sm">{usb.slice(0, 6).map((u) => (
            <li key={`${u.ts}-${u.serial}-${u.event}`} className="flex items-center justify-between gap-3">
              <div className="min-w-0"><div className="truncate">{u.name || `${u.vendor_id}:${u.product_id}`}</div><div className="text-xs text-muted">{u.event} · {timeAgo(u.ts)}</div></div>
              <StatusPill status={u.usb_status} />
            </li>))}
          </ul>
        )}
      </Card>
    </div>
  )
}
