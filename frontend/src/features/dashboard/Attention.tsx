import { CheckCircle2, ChevronRight } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { SEVERITY_ICON, SyntheticBadge } from '@/components/ui/badges'
import { Overlay } from '@/components/ui/overlay'
import { Panel } from '@/components/ui/panel'
import { EmptyState } from '@/components/ui/states'
import { DomainDetail } from '@/features/intelligence/Domains'
import type { Severity } from '@/types/api'
import { timeAgo } from '@/utils/format'
import { useAlertFeed, useDomains, useFleet } from './data'

const COLOR = { critical: '#ef4444', high: '#ec4899', medium: '#f59e0b', low: '#38bdf8' }
const RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 }
interface Item { key: string; severity: Severity; kind: string; text: string; endpoint: string; at: string | null; action: string; to?: string; domain?: string; synthetic?: boolean }

/** Fixed rules over data already loaded: what to look at first. */
export function AttentionCenter() {
  const feed = useAlertFeed()
  const fleet = useFleet()
  const domains = useDomains(24)
  const [open, setOpen] = useState<string | null>(null)
  const close = useCallback(() => setOpen(null), [])
  const items: Item[] = []

  for (const a of feed.data?.items ?? []) {
    const critical = a.severity === 'critical' && (a.status === 'new' || a.status === 'acknowledged' || a.status === 'investigating')
    if (!critical && a.status !== 'new') continue
    items.push({ key: a.id, severity: a.severity, kind: critical ? 'Critical open alert' : 'Unacknowledged alert', text: a.title, endpoint: a.device_hostname ?? '—', at: a.created_at, action: 'Investigate', to: `/alerts?open=${a.id}`, synthetic: a.is_synthetic })
  }
  for (const d of fleet.data?.items ?? []) {
    if (d.status !== 'active') continue
    const base = { endpoint: d.hostname, at: d.last_heartbeat_at, action: 'View device', to: `/devices/${d.id}`, synthetic: d.is_synthetic }
    if (!d.online) items.push({ ...base, key: `off-${d.id}`, severity: 'medium', kind: 'Offline endpoint', text: 'Agent has stopped reporting' })
    const hot = ([['CPU', d.cpu_percent], ['Memory', d.ram_percent], ['Disk', d.disk_percent]] as const).filter(([, v]) => (v ?? 0) >= 90)
    if (d.online && hot.length) items.push({ ...base, key: `res-${d.id}`, severity: 'medium', kind: 'High resource use', text: hot.map(([k, v]) => `${k} ${v?.toFixed(0)}%`).join(' · ') })
  }
  for (const d of domains.data?.domains ?? []) {
    if (d.flags.length) items.push({ key: `dom-${d.domain}`, severity: 'low', kind: 'Flagged destination', text: d.domain, endpoint: d.devices.map((x) => x.hostname).join(', '), at: d.last_seen, action: 'Review', domain: d.domain })
  }
  items.sort((a, b) => RANK[a.severity] - RANK[b.severity])
  const selected = domains.data?.domains.find((d) => d.domain === open)
  const incomplete = feed.isError || fleet.isError || domains.isError
  const button = 'mt-3 inline-flex items-center gap-1 text-xs font-medium text-electric hover:underline'

  return (
    <Panel title="Needs your attention" eyebrow={`${items.length} pending action${items.length === 1 ? '' : 's'}`} className="border-violet/30">
      {incomplete && <p className="mb-3 text-xs text-amber" role="alert">Some sources could not be loaded, so this list may be incomplete.</p>}
      {items.length === 0 ? (incomplete ? null : <EmptyState icon={CheckCircle2} title="No pending actions" hint="Nothing in the latest alerts, fleet status or flagged destinations needs review." />) : (
        <ul className="grid max-h-96 gap-3 overflow-y-auto md:grid-cols-2 xl:grid-cols-3">
          {items.slice(0, 12).map((i) => {
            const Icon = SEVERITY_ICON[i.severity]
            return (
              <li key={i.key} className="lift rounded-xl border border-border bg-bg-2/70 p-3">
                <p className="flex items-center gap-2 text-xs text-muted"><Icon size={14} style={{ color: COLOR[i.severity] }} aria-hidden /><span className="capitalize">{i.severity}</span> · {i.kind} {i.synthetic && <SyntheticBadge />}</p>
                <p className="mt-1.5 truncate text-sm font-medium" title={i.text}>{i.text}</p>
                <p className="truncate text-xs text-faint">{i.endpoint} · {timeAgo(i.at)}</p>
                {i.to ? <Link to={i.to} className={button}>{i.action}<ChevronRight size={12} aria-hidden /></Link>
                  : <button onClick={() => setOpen(i.domain ?? null)} className={button}>{i.action}<ChevronRight size={12} aria-hidden /></button>}
              </li>
            )
          })}
        </ul>
      )}
      {items.length > 12 && <p className="mt-3 text-xs text-faint">Showing the 12 highest-severity of {items.length}.</p>}
      <Overlay open={!!selected} onClose={close} title={selected?.domain ?? ''} side>{selected && <DomainDetail row={selected} />}</Overlay>
    </Panel>
  )
}
