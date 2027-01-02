import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Cpu, HardDrive, MemoryStick, ShieldAlert, ShieldCheck, type LucideIcon } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { PermissionGate } from '@/components/PermissionGate'
import { Alert } from '@/components/ui/alert'
import { RiskMeter, SeverityBadge, StatusPill, SyntheticBadge } from '@/components/ui/badges'
import { Button } from '@/components/ui/button'
import { Overlay } from '@/components/ui/overlay'
import { Panel } from '@/components/ui/panel'
import { EmptyState, ErrorState, Loading } from '@/components/ui/states'
import { Row, Table } from '@/components/ui/table'
import { toast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { api, ApiError } from '@/services/api'
import type { DeviceDetail } from '@/types/api'
import { fmtDate, pct, timeAgo } from '@/utils/format'
import { INVENTORY_TABS, InventoryPanel, type InventoryTab } from './Inventory'

const TABS = ['Overview', ...INVENTORY_TABS, 'Processes', 'Network', 'USB History', 'Security Alerts'] as const
const RANGES = [[5, '5 min'], [15, '15 min'], [30, '30 min'], [0, 'All']] as const

function Usage({ icon: Icon, title, value, color }: { icon: LucideIcon; title: string; value: number | null; color: string }) {
  return (
    <div className="glass p-4">
      <div className="flex items-center gap-2 text-sm text-muted"><Icon size={15} style={{ color }} aria-hidden />{title}</div>
      <div className="mt-2 text-3xl font-semibold">{pct(value)}</div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, value ?? 0)}%`, background: color }} /></div>
    </div>
  )
}

export function DeviceDetailPage() {
  const { id = '' } = useParams()
  const qc = useQueryClient()
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview')
  const [range, setRange] = useState(0)
  const [confirm, setConfirm] = useState(false)
  const q = useQuery({ queryKey: ['device', id], queryFn: () => api<DeviceDetail>(`/devices/${id}`), refetchInterval: 10_000 })
  const revoke = useMutation({
    mutationFn: () => api(`/devices/${id}/revoke`, { method: 'POST' }),
    onSuccess: () => { setConfirm(false); toast('Device revoked.'); void qc.invalidateQueries({ queryKey: ['device', id] }) },
    onError: (e) => toast(e instanceof ApiError ? e.message : 'Could not revoke the device.', 'error'),
  })

  if (q.isPending) return <Loading what="device" />
  if (q.isError) return <ErrorState what="device" onRetry={() => void q.refetch()} />
  const { device: d, metrics, processes, connections, usb_events, alerts } = q.data
  // The range is measured back from the newest sample, so an offline device still shows its last data.
  const latest = metrics.length ? new Date(metrics[metrics.length - 1]!.ts).getTime() : 0
  const samples = metrics.filter((m) => !range || latest - new Date(m.ts).getTime() <= range * 60_000)
  // Samples can span several days (agent stopped in between), so show the date when they do.
  const multiDay = new Set(samples.map((m) => new Date(m.ts).toDateString())).size > 1
  const chart = samples
    .map((m) => ({ t: new Date(m.ts).toLocaleString([], { ...(multiDay && { day: 'numeric', month: 'short' }), hour: '2-digit', minute: '2-digit' }), CPU: m.cpu_percent, Memory: m.ram_percent, Disk: m.disk_percent }))
  const onTabKey = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length]!
    setTab(next)
    document.getElementById(`tab-${next}`)?.focus()
  }
  const facts: [string, string][] = [
    ['IP address', d.ip_address || '—'], ['Agent version', d.agent_version || '—'], ['Group', d.device_group || 'Not set'],
    ['Registered', fmtDate(d.registered_at)], ['Last heartbeat', timeAgo(d.last_heartbeat_at)], ['Open alerts', String(d.open_alerts)],
  ]

  return (
    <div className="space-y-4">
      <Link to="/devices" className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft size={14} aria-hidden /> Devices</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">{d.hostname} <StatusPill status={d.status === 'revoked' ? 'revoked' : d.online ? 'online' : 'offline'} />{d.is_synthetic && <SyntheticBadge />}</h1>
          <p className="mt-1 text-sm text-muted">{d.os_info || 'Operating system not reported'} · last seen {timeAgo(d.last_heartbeat_at)}</p>
        </div>
        <PermissionGate permission="devices:manage">{d.status === 'active' && <Button variant="danger" size="sm" onClick={() => setConfirm(true)}>Revoke device</Button>}</PermissionGate>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Usage icon={Cpu} title="CPU usage" value={d.cpu_percent} color="#8b5cf6" />
        <Usage icon={MemoryStick} title="Memory usage" value={d.ram_percent} color="#ec4899" />
        <Usage icon={HardDrive} title="Disk usage" value={d.disk_percent} color="#f59e0b" />
        <div className="glass p-4">
          <div className="flex items-center gap-2 text-sm text-muted"><ShieldAlert size={15} className="text-electric" aria-hidden />Risk score</div>
          <div className="mt-2 text-3xl font-semibold">{d.risk_score}<span className="text-base text-faint">/100</span></div>
          <div className="mt-2"><RiskMeter score={d.risk_score} level={d.risk_level} /></div>
          <p className="mt-2 text-[11px] text-faint">Heuristic from open alert severities, not a probability.</p>
        </div>
      </div>

      <Panel title="Performance history" eyebrow={`${chart.length} samples`} actions={
        <div role="group" aria-label="Time range" className="flex rounded-lg border border-border p-0.5">
          {RANGES.map(([v, text]) => <button key={v} onClick={() => setRange(v)} aria-pressed={range === v} className={cn('rounded-md px-2.5 py-1 text-xs', range === v ? 'bg-violet/25 text-fg' : 'text-muted hover:text-fg')}>{text}</button>)}
        </div>
      }>
        {chart.length < 2 ? <EmptyState title="Waiting for metrics" hint="The agent reports CPU, RAM and disk every 15 seconds." /> : (
          <div className="h-72" role="img" aria-label="Line chart of CPU, memory and disk usage over time">
            <ResponsiveContainer>
              <LineChart data={chart} margin={{ left: -8, right: 4 }}>
                <CartesianGrid stroke="#25253a" strokeDasharray="3 6" vertical={false} />
                <XAxis dataKey="t" stroke="#8a8aa3" fontSize={11} tickLine={false} axisLine={false} minTickGap={40} />
                <YAxis stroke="#8a8aa3" fontSize={11} tickLine={false} axisLine={false} domain={[0, 100]} unit="%" width={48} />
                <Tooltip contentStyle={{ background: '#161625', border: '1px solid #25253a', borderRadius: 12, fontSize: 12 }} />
                <Legend />
                <Line type="monotone" dataKey="CPU" stroke="#8b5cf6" dot={false} strokeWidth={2} />
                <Line type="monotone" dataKey="Memory" stroke="#ec4899" dot={false} strokeWidth={2} />
                <Line type="monotone" dataKey="Disk" stroke="#f59e0b" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      <p className="flex items-start gap-2 rounded-xl border border-cyan/30 bg-cyan/5 px-4 py-3 text-sm text-muted">
        <ShieldCheck size={16} className="mt-0.5 shrink-0 text-cyan" aria-hidden />
        <span><strong className="text-fg">Data collection transparency:</strong> the agent reports metadata only. Hardware, OS, signed-in user names, security settings and installed programs are included. Command lines, network payloads, file contents, keystrokes, passwords and browser data are not collected.</span>
      </p>

      <section className="glass overflow-hidden">
        <div role="tablist" aria-label="Device data" onKeyDown={onTabKey} className="flex gap-1 overflow-x-auto border-b border-border p-2">
          {TABS.map((t) => (
            <button key={t} id={`tab-${t}`} role="tab" aria-selected={tab === t} aria-controls="device-panel" tabIndex={tab === t ? 0 : -1} onClick={() => setTab(t)} className={cn('whitespace-nowrap rounded-lg px-4 py-2 text-sm', tab === t ? 'bg-violet/20 text-fg' : 'text-muted hover:text-fg')}>{t}</button>
          ))}
        </div>
        <div id="device-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === 'Overview' && (
            <dl className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">{facts.map(([k, v]) => <div key={k}><dt className="eyebrow">{k}</dt><dd className="mt-1 break-words text-sm">{v}</dd></div>)}</dl>
          )}
          {(INVENTORY_TABS as readonly string[]).includes(tab) && <InventoryPanel deviceId={d.id} tab={tab as InventoryTab} />}
          {tab === 'Processes' && (processes.length === 0 ? <EmptyState title="No process snapshot yet" hint="Process metadata (name, PID, path, CPU, memory) is sampled every two minutes. Command lines are never collected." /> : (
            <Table cols={['Process', 'PID', 'Parent', 'CPU', 'Memory', 'Path']} min={720}>
              {processes.slice(0, 60).map((p) => <Row key={p.pid}><td className="px-4 py-2">{p.name}</td><td className="px-4 py-2 text-muted">{p.pid}</td><td className="px-4 py-2 text-muted">{p.ppid ?? '—'}</td><td className="px-4 py-2">{p.cpu_percent}%</td><td className="px-4 py-2">{p.memory_percent}%</td><td className="max-w-80 truncate px-4 py-2 text-muted" title={p.exe_path ?? ''}>{p.exe_path ?? '—'}</td></Row>)}
            </Table>
          ))}
          {tab === 'Network' && (connections.length === 0 ? <EmptyState title="No connection snapshot yet" hint="Connection metadata (addresses, ports, owning process) is sampled every minute; no payloads are captured." /> : (
            <Table cols={['Process', 'Proto', 'Local', 'Remote', 'State']} min={720}>
              {connections.slice(0, 100).map((c, i) => <Row key={i}><td className="px-4 py-2">{c.process_name ?? '—'} <span className="text-muted">{c.pid ?? ''}</span></td><td className="px-4 py-2 uppercase text-muted">{c.proto}</td><td className="px-4 py-2">{c.local_addr}:{c.local_port}</td><td className="px-4 py-2">{c.remote_addr ? `${c.remote_addr}:${c.remote_port}` : '—'}</td><td className="px-4 py-2 text-muted">{c.state}</td></Row>)}
            </Table>
          ))}
          {tab === 'USB History' && (usb_events.length === 0 ? <EmptyState title="No USB events" hint="Removable USB storage connect/disconnect events appear here." /> : (
            <Table cols={['Time', 'Event', 'Device', 'Vendor:Product', 'Policy']}>
              {usb_events.map((e, i) => <Row key={i}><td className="px-4 py-2 text-muted">{fmtDate(e.ts)}</td><td className="px-4 py-2 capitalize">{e.event}</td><td className="px-4 py-2">{e.name || '—'}</td><td className="px-4 py-2 text-muted">{e.vendor_id}:{e.product_id}</td><td className="px-4 py-2"><StatusPill status={e.usb_status} /></td></Row>)}
            </Table>
          ))}
          {tab === 'Security Alerts' && (alerts.length === 0 ? <EmptyState title="No alerts for this device" /> : (
            <Table cols={['Title', 'Severity', 'When', 'Status']}>
              {alerts.map((a) => <Row key={a.id}><td className="px-4 py-2"><Link className="hover:underline" to={`/alerts?open=${a.id}`}>{a.title}</Link></td><td className="px-4 py-2"><SeverityBadge severity={a.severity} /></td><td className="px-4 py-2 text-muted">{timeAgo(a.created_at)}</td><td className="px-4 py-2"><StatusPill status={a.status} /></td></Row>)}
            </Table>
          ))}
        </div>
      </section>

      <Overlay open={confirm} onClose={() => setConfirm(false)} title="Revoke this device?">
        <div className="space-y-4">
          <Alert kind="error">The agent's credentials stop working immediately. To monitor this computer again it must be re-enrolled with a new token (after removing this record).</Alert>
          <div className="flex gap-2"><Button variant="danger" onClick={() => revoke.mutate()} disabled={revoke.isPending}>{revoke.isPending ? 'Revoking…' : 'Revoke'}</Button><Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button></div>
        </div>
      </Overlay>
    </div>
  )
}
