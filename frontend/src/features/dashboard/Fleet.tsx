import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Monitor } from 'lucide-react'
import { RiskMeter, StatusPill, SyntheticBadge, UsageBar } from '@/components/ui/badges'
import { Panel } from '@/components/ui/panel'
import { EmptyState, ErrorState, Loading } from '@/components/ui/states'
import { timeAgo } from '@/utils/format'
import { useFleet } from './data'

const FILTERS = ['all', 'online', 'offline', 'revoked'] as const
const state = (d: { status: string; online: boolean }) => (d.status === 'revoked' ? 'revoked' : d.online ? 'online' : 'offline')

export function EndpointFleet() {
  const fleet = useFleet()
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all')
  const all = fleet.data?.items ?? []
  const total = fleet.data?.total ?? 0
  const online = all.filter((d) => state(d) === 'online').length
  const offline = all.filter((d) => state(d) === 'offline').length
  const needle = text.trim().toLowerCase()
  const rows = all.filter((d) => (filter === 'all' || state(d) === filter) && (!needle || d.hostname.toLowerCase().includes(needle)))

  return (
    <Panel title="Endpoint Fleet" eyebrow={`${total} registered · ${online} online · ${offline} offline`} flush actions={
      <>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search hostname" aria-label="Search fleet" className="control w-44" />
        <div role="group" aria-label="Status filter" className="flex rounded-lg border border-border p-0.5">
          {FILTERS.map((f) => <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f} className={`rounded-md px-2.5 py-1 text-xs capitalize ${filter === f ? 'bg-violet/25 text-fg' : 'text-muted hover:text-fg'}`}>{f}</button>)}
        </div>
        <Link to="/devices" className="text-electric hover:underline">View all devices</Link>
      </>
    }>
      {fleet.isPending ? <Loading what="fleet" /> : fleet.isError ? <ErrorState what="fleet" onRetry={() => void fleet.refetch()} /> : all.length === 0 ? (
        <EmptyState icon={Monitor} title="No devices registered" hint="Add a device and enroll the Windows agent to see it here." />
      ) : rows.length === 0 ? <EmptyState title="No devices match" /> : (
        <div className="max-h-[420px] overflow-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="sticky top-0 bg-card"><tr>{['Device / Hostname', 'Operating system', 'Connection', 'CPU', 'Memory', 'Disk', 'Risk score', 'Last seen', ''].map((h, i) => <th key={h || i} className="eyebrow px-4 py-2.5">{h || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
            <tbody>{rows.map((d) => (
              <tr key={d.id} onClick={() => navigate(`/devices/${d.id}`)} className="cursor-pointer border-t border-border transition-colors hover:bg-violet/5">
                <td className="px-4 py-2.5"><Link to={`/devices/${d.id}`} onClick={(e) => e.stopPropagation()} className="font-medium hover:underline">{d.hostname}</Link> {d.is_synthetic && <SyntheticBadge />}</td>
                <td className="max-w-48 truncate px-4 py-2.5 text-muted" title={d.os_info}>{d.os_info || '—'}</td>
                <td className="px-4 py-2.5"><StatusPill status={state(d)} /></td>
                <td className="px-4 py-2.5"><UsageBar name="CPU" value={d.cpu_percent} /></td>
                <td className="px-4 py-2.5"><UsageBar name="Memory" value={d.ram_percent} /></td>
                <td className="px-4 py-2.5"><UsageBar name="Disk" value={d.disk_percent} /></td>
                <td className="px-4 py-2.5"><RiskMeter score={d.risk_score} level={d.risk_level} /></td>
                <td className="whitespace-nowrap px-4 py-2.5 text-muted">{timeAgo(d.last_heartbeat_at)}</td>
                <td className="px-4 py-2.5 text-faint"><ChevronRight size={16} aria-hidden /></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {total > all.length && <p className="px-5 py-3 text-xs text-faint">Showing the {all.length} most recently registered of {total}.</p>}
    </Panel>
  )
}
