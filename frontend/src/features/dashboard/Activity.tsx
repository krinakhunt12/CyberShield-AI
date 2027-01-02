import { Cpu, Network, Usb, Zap, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { SEVERITY_COLOR, SeverityBadge, StatusPill, SyntheticBadge } from '@/components/ui/badges'
import { Panel } from '@/components/ui/panel'
import { EmptyState } from '@/components/ui/states'
import type { Alert } from '@/types/api'
import { fmtDate, timeAgo } from '@/utils/format'

const ICON: Record<string, LucideIcon> = { process: Cpu, network: Network, usb: Usb, resource: Zap }

export function ActivityTimeline({ alerts }: { alerts: Alert[] }) {
  return (
    <Panel title="Recent security events" eyebrow="Newest first" actions={<Link to="/alerts?status=all" className="text-electric hover:underline">View all events</Link>}>
      {alerts.length === 0 ? <EmptyState title="No alerts yet" hint="Detections from your devices will be listed here in real time." /> : (
        <ol>
          {alerts.slice(0, 8).map((a, i, list) => {
            const Icon = ICON[a.category] ?? Zap
            return (
              <li key={a.id} className="relative flex gap-3 pb-4 last:pb-0">
                {i < list.length - 1 && <span className="absolute bottom-0 left-4 top-8 w-px bg-border" aria-hidden />}
                <span className="grid size-8 shrink-0 place-items-center rounded-full border border-border bg-card-2" style={{ color: SEVERITY_COLOR[a.severity] }} aria-hidden><Icon size={14} /></span>
                <div className="min-w-0 flex-1">
                  <Link to={`/alerts?open=${a.id}`} className="block truncate text-sm font-medium hover:underline" title={a.title}>{a.title}</Link>
                  <p className="truncate text-xs text-faint">{a.device_hostname ?? '—'} · <span className="capitalize">{a.category}</span> · <time dateTime={a.created_at} title={fmtDate(a.created_at)}>{timeAgo(a.created_at)}</time></p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5"><SeverityBadge severity={a.severity} /><StatusPill status={a.status} />{a.is_synthetic && <SyntheticBadge />}</div>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </Panel>
  )
}
