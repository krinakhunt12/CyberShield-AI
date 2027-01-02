import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bars } from '@/components/ui/bars'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/panel'
import { EmptyState, ErrorState, Loading, PageHeader } from '@/components/ui/states'
import { Row, Table } from '@/components/ui/table'
import { api } from '@/services/api'
import type { NetworkConnection, NetworkOverview, Page } from '@/types/api'
import { timeAgo } from '@/utils/format'
import { DomainIntelligence } from './Domains'

const STATES = ['ESTABLISHED', 'LISTEN', 'TIME_WAIT', 'CLOSE_WAIT', 'SYN_SENT', 'NONE']

function Connections() {
  const [f, setF] = useState({ q: '', state: '', proto: '' })
  const [page, setPage] = useState(1)
  const set = (patch: Partial<typeof f>) => { setF((p) => ({ ...p, ...patch })); setPage(1) }
  const qs = new URLSearchParams({ page: String(page), page_size: '25' })
  for (const [k, v] of Object.entries(f)) if (v) qs.set(k, v)
  const q = useQuery({ queryKey: ['devices', 'connections', qs.toString()], queryFn: () => api<Page<NetworkConnection>>(`/network/connections?${qs}`), refetchInterval: 30_000 })

  return (
    <Panel title="Active connections" eyebrow={`Latest snapshot · ${q.data?.total ?? 0} rows`} flush actions={
      <>
        <input value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Process, address or host" aria-label="Search connections" className="control w-56" />
        <select value={f.state} onChange={(e) => set({ state: e.target.value })} aria-label="State" className="control"><option value="">All states</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select>
        <select value={f.proto} onChange={(e) => set({ proto: e.target.value })} aria-label="Protocol" className="control"><option value="">TCP + UDP</option><option value="tcp">TCP</option><option value="udp">UDP</option></select>
      </>
    }>
      {q.isPending ? <Loading what="connections" /> : q.isError ? <ErrorState what="connections" onRetry={() => void q.refetch()} /> : q.data.items.length === 0 ? <EmptyState title="No connections match" /> : (
        <Table cols={['Device', 'Process', 'Protocol', 'Local', 'Remote', 'State']} min={860}>
          {q.data.items.map((c) => (
            <Row key={c.id}>
              <td className="px-4 py-2"><Link to={`/devices/${c.device_id}`} className="hover:underline">{c.hostname}</Link></td>
              <td className="px-4 py-2">{c.process_name ?? '—'} <span className="text-xs text-faint">{c.pid ?? ''}</span></td>
              <td className="px-4 py-2 uppercase text-muted">{c.proto}</td>
              <td className="break-all px-4 py-2 font-mono text-xs">{c.local_addr}:{c.local_port}</td>
              <td className="break-all px-4 py-2 font-mono text-xs">{c.remote_addr ? `${c.remote_addr}:${c.remote_port}` : '—'}</td>
              <td className="px-4 py-2 text-muted">{c.state || '—'}</td>
            </Row>
          ))}
        </Table>
      )}
      {q.data && q.data.total > q.data.page_size && (
        <div className="flex items-center gap-3 border-t border-border px-5 py-3 text-sm">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span>Page {page} of {Math.ceil(q.data.total / q.data.page_size)}</span>
          <Button size="sm" variant="outline" disabled={page * q.data.page_size >= q.data.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </Panel>
  )
}

function Overview() {
  const q = useQuery({ queryKey: ['devices', 'network'], queryFn: () => api<NetworkOverview>('/network/overview'), refetchInterval: 30_000 })
  if (q.isPending) return <Loading what="network overview" />
  if (q.isError) return <ErrorState what="network overview" onRetry={() => void q.refetch()} />
  const o = q.data
  const tiles: [string, number, string][] = [
    ['Connections', o.total, `${o.devices_reporting} device(s) · ${o.last_snapshot ? timeAgo(o.last_snapshot) : 'no snapshot'}`],
    ['Established', o.established, 'Active sessions'], ['Remote hosts', o.remote_hosts, 'Distinct addresses'],
    ['Listening ports', o.listening_total, 'Accepting connections'], ['Reachable from network', o.exposed, 'Not bound to loopback'],
  ]
  const charts: [string, { name: string; count: number }[]][] = [['Top processes', o.by_process], ['Connection states', o.by_state], ['Top remote ports', o.by_remote_port], ['Top remote hosts', o.by_remote_host]]
  return (
    <>
      <dl className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {tiles.map(([k, v, note]) => <div key={k} className="glass p-4"><dt className="text-sm text-muted">{k}</dt><dd className="text-3xl font-semibold">{v}</dd><dd className="text-xs text-faint">{note}</dd></div>)}
      </dl>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {charts.map(([title, rows]) => <Panel key={title} title={title}>{rows.length ? <Bars rows={rows} /> : <EmptyState title="No data yet" />}</Panel>)}
      </div>
      <Panel title="Listening ports" eyebrow="Services waiting for connections" flush>
        {o.listening.length === 0 ? <EmptyState title="No listening ports reported" /> : (
          <Table cols={['Device', 'Port', 'Protocol', 'Process', 'Bound to', 'Reach']}>
            {o.listening.map((l) => (
              <Row key={`${l.device_id}-${l.proto}-${l.address}-${l.port}`}>
                <td className="px-4 py-2"><Link to={`/devices/${l.device_id}`} className="hover:underline">{l.hostname}</Link></td>
                <td className="px-4 py-2 font-semibold">{l.port}</td><td className="px-4 py-2 uppercase text-muted">{l.proto}</td>
                <td className="px-4 py-2">{l.process ?? '—'}</td><td className="px-4 py-2 font-mono text-xs text-muted">{l.address}</td>
                <td className="px-4 py-2 text-xs">{l.exposed ? <span className="text-amber">Network</span> : <span className="text-faint">This computer only</span>}</td>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
    </>
  )
}

export function NetworkPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="Network Activity" subtitle="Which processes listen and connect where. Connection metadata only; payloads are never captured." />
      <Overview />
      <Connections />
      <DomainIntelligence />
    </div>
  )
}
