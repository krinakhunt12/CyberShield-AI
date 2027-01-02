import { Link } from 'react-router-dom'
import { SeverityBadge, SyntheticBadge } from '@/components/ui/badges'
import { Panel } from '@/components/ui/panel'
import { EmptyState, ErrorState, Loading } from '@/components/ui/states'
import { isOpen, useAlertFeed } from '@/features/dashboard/data'
import { timeAgo } from '@/utils/format'

const tally = (values: string[]) => [...values.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1])

function Bars({ rows }: { rows: [string, number, string?][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]))
  return (
    <ul className="space-y-2.5">
      {rows.map(([name, n, to]) => (
        <li key={name}>
          <div className="mb-1 flex justify-between text-sm">{to ? <Link to={to} className="truncate hover:underline">{name}</Link> : <span className="truncate capitalize">{name}</span>}<span className="text-muted">{n}</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-violet to-pink" style={{ width: `${(n / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  )
}

/** Categories, affected endpoints and process detections, derived from the latest 100 alerts. */
export function ThreatBreakdown() {
  const feed = useAlertFeed()
  const alerts = feed.data?.items ?? []
  const categories = tally(alerts.map((a) => a.category))
  const endpoints = tally(alerts.filter(isOpen).flatMap((a) => (a.device_id ? [a.device_id] : []))).slice(0, 5)
    .map(([id, n]): [string, number, string] => [alerts.find((a) => a.device_id === id)?.device_hostname ?? 'Unknown device', n, `/devices/${id}`])
  const processes = alerts.filter((a) => a.category === 'process').slice(0, 5)
  const body = (empty: string, has: boolean, node: React.ReactNode) =>
    feed.isPending ? <Loading what="threat data" /> : feed.isError ? <ErrorState what="threat data" /> : has ? node : <EmptyState title={empty} />

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Panel title="Most active categories" eyebrow="Latest 100 alerts">
        {body('No detections yet', categories.length > 0, <Bars rows={categories.slice(0, 5)} />)}
      </Panel>
      <Panel title="Top affected endpoints" eyebrow="Open alerts in latest 100">
        {body('No endpoints with open alerts', endpoints.length > 0, <Bars rows={endpoints} />)}
      </Panel>
      <Panel title="Suspicious process activity" eyebrow="Process rule detections">
        {body('No process detections', processes.length > 0, (
          <ul className="space-y-3">{processes.map((a) => (
            <li key={a.id} className="text-sm">
              <div className="flex items-start justify-between gap-2"><Link to={`/alerts?open=${a.id}`} className="min-w-0 truncate hover:underline" title={a.title}>{a.title}</Link><SeverityBadge severity={a.severity} /></div>
              <div className="flex items-center gap-2 text-xs text-faint">{a.device_hostname ?? '—'} · {timeAgo(a.created_at)} {a.is_synthetic && <SyntheticBadge />}</div>
            </li>))}
          </ul>
        ))}
      </Panel>
    </div>
  )
}
