import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { PermissionGate } from '@/components/PermissionGate'
import { Alert } from '@/components/ui/alert'
import { RiskMeter, SeverityBadge, StatusPill, SyntheticBadge } from '@/components/ui/badges'
import { Button } from '@/components/ui/button'
import { Overlay } from '@/components/ui/overlay'
import { EmptyState, ErrorState, Loading } from '@/components/ui/states'
import { cn } from '@/lib/utils'
import { api } from '@/services/api'
import type { DeviceDetail } from '@/types/api'
import { fmtDate, pct, timeAgo } from '@/utils/format'

const TABS = ['Processes', 'Network', 'USB', 'Alerts'] as const

function Th({ cols }: { cols: string[] }) {
  return <thead className="bg-black/30 text-muted"><tr>{cols.map((c) => <th key={c} className="px-4 py-2.5 font-normal">{c}</th>)}</tr></thead>
}

export function DeviceDetailPage() {
  const { id = '' } = useParams()
  const qc = useQueryClient()
  const [tab, setTab] = useState<(typeof TABS)[number]>('Processes')
  const [confirm, setConfirm] = useState(false)
  const q = useQuery({ queryKey: ['device', id], queryFn: () => api<DeviceDetail>(`/devices/${id}`), refetchInterval: 10_000 })
  const revoke = useMutation({ mutationFn: () => api(`/devices/${id}/revoke`, { method: 'POST' }), onSuccess: () => { setConfirm(false); void qc.invalidateQueries({ queryKey: ['device', id] }) } })

  if (q.isPending) return <Loading what="device" />
  if (q.isError) return <ErrorState what="device" />
  const { device: d, metrics, processes, connections, usb_events, alerts } = q.data
  const chart = metrics.map((m) => ({ t: new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), CPU: m.cpu_percent, RAM: m.ram_percent, Disk: m.disk_percent }))

  return (
    <div className="space-y-5">
      <Link to="/devices" className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft size={14} aria-hidden /> Devices</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-semibold">{d.hostname} {d.is_synthetic && <SyntheticBadge />}</h1>
          <p className="mt-1 text-sm text-muted">{d.os_info}</p>
        </div>
        <div className="flex items-center gap-3">
          <StatusPill status={d.status === 'revoked' ? 'revoked' : d.online ? 'online' : 'offline'} />
          <PermissionGate permission="devices:manage">{d.status === 'active' && <Button variant="danger" size="sm" onClick={() => setConfirm(true)}>Revoke device</Button>}</PermissionGate>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[['IP address', d.ip_address || '—'], ['Agent version', d.agent_version || '—'], ['Registered', fmtDate(d.registered_at)], ['Last heartbeat', timeAgo(d.last_heartbeat_at)]].map(([k, v]) => (
          <div key={k} className="glass p-4"><div className="text-xs text-muted">{k}</div><div className="mt-1 truncate text-sm font-medium">{v}</div></div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="glass p-6 lg:col-span-2">
          <h2 className="mb-4 text-xl font-medium">Resource utilization</h2>
          {chart.length < 2 ? <EmptyState title="Waiting for metrics" hint="The agent reports CPU, RAM and disk every 15 seconds." /> : (
            <div className="h-64" role="img" aria-label="Line chart of CPU, RAM and disk usage over time">
              <ResponsiveContainer>
                <LineChart data={chart}>
                  <CartesianGrid stroke="#1f1d2e" vertical={false} />
                  <XAxis dataKey="t" stroke="#9a98b0" fontSize={11} minTickGap={40} />
                  <YAxis stroke="#9a98b0" fontSize={11} domain={[0, 100]} unit="%" width={40} />
                  <Tooltip contentStyle={{ background: '#0d0d16', border: '1px solid #1f1d2e', borderRadius: 12 }} />
                  <Legend />
                  <Line type="monotone" dataKey="CPU" stroke="#8b5cf6" dot={false} strokeWidth={2} />
                  <Line type="monotone" dataKey="RAM" stroke="#ec4899" dot={false} strokeWidth={2} />
                  <Line type="monotone" dataKey="Disk" stroke="#f5b544" dot={false} strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
        <section className="glass p-6">
          <h2 className="mb-4 text-xl font-medium">Security posture</h2>
          <RiskMeter score={d.risk_score} level={d.risk_level} />
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Open alerts</dt><dd>{d.open_alerts}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">CPU / RAM / Disk</dt><dd>{pct(d.cpu_percent)} / {pct(d.ram_percent)} / {pct(d.disk_percent)}</dd></div>
          </dl>
          <p className="mt-5 text-xs text-muted">Risk is a transparent heuristic from open alert severities, not a calibrated probability.</p>
        </section>
      </div>

      <section className="glass overflow-hidden">
        <div role="tablist" className="flex gap-1 border-b border-border p-3">
          {TABS.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn('rounded-lg px-4 py-2 text-sm', tab === t ? 'bg-violet/20 text-fg' : 'text-muted hover:text-fg')}>{t}</button>
          ))}
        </div>
        <div className="overflow-x-auto" role="tabpanel">
          {tab === 'Processes' && (processes.length === 0 ? <EmptyState title="No process snapshot yet" hint="Process metadata (name, PID, path, CPU, memory) is sampled every two minutes. Command lines are never collected." /> : (
            <table className="w-full min-w-[720px] text-left text-sm"><Th cols={['Process', 'PID', 'Parent', 'CPU', 'Memory', 'Path']} />
              <tbody>{processes.slice(0, 60).map((p) => (
                <tr key={p.pid} className="border-t border-border"><td className="px-4 py-2">{p.name}</td><td className="px-4 py-2 text-muted">{p.pid}</td><td className="px-4 py-2 text-muted">{p.ppid ?? '—'}</td><td className="px-4 py-2">{p.cpu_percent}%</td><td className="px-4 py-2">{p.memory_percent}%</td><td className="max-w-80 truncate px-4 py-2 text-muted" title={p.exe_path ?? ''}>{p.exe_path ?? '—'}</td></tr>))}</tbody></table>
          ))}
          {tab === 'Network' && (connections.length === 0 ? <EmptyState title="No connection snapshot yet" hint="Connection metadata (addresses, ports, owning process) is sampled every minute; no payloads are captured." /> : (
            <table className="w-full min-w-[720px] text-left text-sm"><Th cols={['Process', 'Proto', 'Local', 'Remote', 'State']} />
              <tbody>{connections.slice(0, 100).map((c, i) => (
                <tr key={i} className="border-t border-border"><td className="px-4 py-2">{c.process_name ?? '—'} <span className="text-muted">{c.pid ?? ''}</span></td><td className="px-4 py-2 uppercase text-muted">{c.proto}</td><td className="px-4 py-2">{c.local_addr}:{c.local_port}</td><td className="px-4 py-2">{c.remote_addr ? `${c.remote_addr}:${c.remote_port}` : '—'}</td><td className="px-4 py-2 text-muted">{c.state}</td></tr>))}</tbody></table>
          ))}
          {tab === 'USB' && (usb_events.length === 0 ? <EmptyState title="No USB events" hint="Removable USB storage connect/disconnect events appear here." /> : (
            <table className="w-full min-w-[640px] text-left text-sm"><Th cols={['Time', 'Event', 'Device', 'Vendor:Product', 'Policy']} />
              <tbody>{usb_events.map((e, i) => (
                <tr key={i} className="border-t border-border"><td className="px-4 py-2 text-muted">{fmtDate(e.ts)}</td><td className="px-4 py-2 capitalize">{e.event}</td><td className="px-4 py-2">{e.name || '—'}</td><td className="px-4 py-2 text-muted">{e.vendor_id}:{e.product_id}</td><td className="px-4 py-2"><StatusPill status={e.usb_status} /></td></tr>))}</tbody></table>
          ))}
          {tab === 'Alerts' && (alerts.length === 0 ? <EmptyState title="No alerts for this device" /> : (
            <table className="w-full min-w-[640px] text-left text-sm"><Th cols={['Title', 'Severity', 'When', 'Status']} />
              <tbody>{alerts.map((a) => (
                <tr key={a.id} className="border-t border-border"><td className="px-4 py-2"><Link className="hover:underline" to={`/alerts?open=${a.id}`}>{a.title}</Link></td><td className="px-4 py-2"><SeverityBadge severity={a.severity} /></td><td className="px-4 py-2 text-muted">{timeAgo(a.created_at)}</td><td className="px-4 py-2"><StatusPill status={a.status} /></td></tr>))}</tbody></table>
          ))}
        </div>
      </section>

      <Overlay open={confirm} onClose={() => setConfirm(false)} title="Revoke this device?">
        <div className="space-y-4">
          <Alert kind="error">The agent's credentials stop working immediately. To monitor this computer again it must be re-enrolled with a new token (after removing this record).</Alert>
          <div className="flex gap-2"><Button variant="danger" onClick={() => revoke.mutate()} disabled={revoke.isPending}>Revoke</Button><Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button></div>
        </div>
      </Overlay>
    </div>
  )
}
