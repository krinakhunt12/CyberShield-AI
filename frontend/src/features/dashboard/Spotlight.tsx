import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { StatusPill, SyntheticBadge, UsageBar } from '@/components/ui/badges'
import { Panel } from '@/components/ui/panel'
import { EmptyState, ErrorState, Loading } from '@/components/ui/states'
import { api } from '@/services/api'
import type { DeviceDetail } from '@/types/api'
import { timeAgo } from '@/utils/format'
import { useFleet } from './data'

/** Live view of one endpoint: utilisation, processes, connections, USB history. */
export function EndpointSpotlight() {
  const devices = useFleet().data?.items ?? []
  const [picked, setPicked] = useState<string | null>(null)
  const focus = devices.find((d) => d.id === picked) ?? devices.find((d) => !d.is_synthetic && d.status === 'active') ?? devices[0]
  const detail = useQuery({ queryKey: ['device', focus?.id], queryFn: () => api<DeviceDetail>(`/devices/${focus?.id}`), enabled: !!focus, refetchInterval: 10_000 })
  if (!focus) return null

  const processes = [...(detail.data?.processes ?? [])].sort((a, b) => b.cpu_percent - a.cpu_percent || b.memory_percent - a.memory_percent).slice(0, 6)
  const connections = detail.data?.connections ?? []
  const byProcess = [...connections.reduce((m, c) => m.set(c.process_name ?? 'unattributed', (m.get(c.process_name ?? 'unattributed') ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).slice(0, 6)
  const usb = (detail.data?.usb_events ?? []).slice(0, 5)

  return (
    <Panel title="Live endpoint" eyebrow={`Heartbeat ${timeAgo(focus.last_heartbeat_at)}`} actions={
      <>
        {focus.is_synthetic && <SyntheticBadge />}
        <label className="flex items-center gap-2 text-muted">Inspect device
          <select value={focus.id} onChange={(e) => setPicked(e.target.value)} className="control">
            {devices.map((d) => <option key={d.id} value={d.id}>{d.hostname}{d.is_synthetic ? ' (synthetic)' : ''}</option>)}
          </select>
        </label>
        <Link to={`/devices/${focus.id}`} className="text-electric hover:underline">Open details</Link>
      </>
    }>
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <StatusPill status={focus.status === 'revoked' ? 'revoked' : focus.online ? 'online' : 'offline'} />
        <span className="flex items-center gap-2"><span className="text-faint">CPU</span><UsageBar name="CPU" value={focus.cpu_percent} /></span>
        <span className="flex items-center gap-2"><span className="text-faint">Memory</span><UsageBar name="Memory" value={focus.ram_percent} /></span>
        <span className="flex items-center gap-2"><span className="text-faint">Disk</span><UsageBar name="Disk" value={focus.disk_percent} /></span>
        <span className="text-faint">{focus.ip_address || 'no IP'} · agent {focus.agent_version}</span>
      </div>
      {detail.isPending ? <Loading what="endpoint" /> : detail.isError ? <ErrorState what="endpoint" /> : (
        <div className="grid gap-5 md:grid-cols-3">
          <div className="min-w-0">
            <h3 className="eyebrow mb-2">Top processes</h3>
            {processes.length === 0 ? <EmptyState title="No process snapshot yet" /> : <ul className="space-y-1.5 text-sm">{processes.map((p) => <li key={p.pid} title={p.exe_path ?? ''} className="flex justify-between gap-2"><span className="truncate">{p.name}</span><span className="whitespace-nowrap text-xs text-faint">CPU {p.cpu_percent}% · MEM {p.memory_percent}%</span></li>)}</ul>}
          </div>
          <div className="min-w-0">
            <h3 className="eyebrow mb-2">Connections · {connections.length}</h3>
            {byProcess.length === 0 ? <EmptyState title="No connection snapshot yet" /> : <ul className="space-y-1.5 text-sm">{byProcess.map(([name, n]) => <li key={name} className="flex justify-between gap-2"><span className="truncate">{name}</span><span className="text-xs text-faint">{n}</span></li>)}</ul>}
          </div>
          <div className="min-w-0">
            <h3 className="eyebrow mb-2">USB history</h3>
            {usb.length === 0 ? <EmptyState title="No USB storage events" /> : <ul className="space-y-2 text-sm">{usb.map((u) => <li key={`${u.ts}-${u.serial}-${u.event}`} className="flex items-center justify-between gap-2"><span className="min-w-0"><span className="block truncate">{u.name || `${u.vendor_id}:${u.product_id}`}</span><span className="text-xs text-faint">{u.event} · {timeAgo(u.ts)}</span></span><StatusPill status={u.usb_status} /></li>)}</ul>}
          </div>
        </div>
      )}
    </Panel>
  )
}
