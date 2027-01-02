import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ErrorState, PageHeader } from '@/components/ui/states'
import { ThreatBreakdown } from '@/features/intelligence/Breakdown'
import { DomainIntelligence } from '@/features/intelligence/Domains'
import { MitreCoverage } from '@/features/intelligence/Mitre'
import { hasPermission, useAuth } from '@/stores/auth'
import { cn } from '@/lib/utils'
import { ActivityTimeline } from './Activity'
import { AttentionCenter } from './Attention'
import { SeverityChart, ThreatDistribution, ThreatTimeline } from './charts'
import { useAlertFeed, useSummary } from './data'
import { EndpointFleet } from './Fleet'
import { MetricGrid, SecurityPosture } from './Posture'
import { EndpointSpotlight } from './Spotlight'

export function DashboardPage() {
  const user = useAuth((s) => s.user)
  const allowed = hasPermission(user, 'alerts:read')
  const canDevices = hasPermission(user, 'devices:read')
  const q = useSummary()
  const feed = useAlertFeed()
  const qc = useQueryClient()
  const fetching = useIsFetching() > 0

  if (!allowed) {
    return <Alert kind="info">Signed in as an employee. Personal device status and security recommendations arrive in a later phase.</Alert>
  }
  if (q.isPending) {
    return (
      <div className="space-y-4" role="status">
        <span className="sr-only">Loading dashboard…</span>
        <div className="skeleton h-8 w-72" aria-hidden /><div className="skeleton h-72" aria-hidden />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-36" aria-hidden />)}</div>
      </div>
    )
  }
  if (q.isError) return <ErrorState what="dashboard" onRetry={() => void q.refetch()} />
  const s = q.data

  return (
    <div className="space-y-4">
      <PageHeader title="Security Command Center" subtitle="Monitor endpoint health, detect suspicious activity, and manage organizational security.">
        <span className="text-sm text-muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
        <Button variant="outline" size="sm" onClick={() => void qc.invalidateQueries()} disabled={fetching}>
          <RefreshCw size={14} className={cn(fetching && 'animate-spin')} aria-hidden /> Refresh
        </Button>
      </PageHeader>

      {s.devices.total === 0 && (
        <Alert kind="info">
          No devices are reporting yet. <Link className="underline" to="/devices">Add a device</Link> to install the agent and see live data here.
        </Alert>
      )}

      <SecurityPosture s={s} />
      <MetricGrid s={s} />

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        <ThreatTimeline data={s.alerts_by_hour} />
        <ThreatDistribution data={s.alerts.by_category} />
        <SeverityChart data={s.alerts.by_severity_open} />
      </div>

      <AttentionCenter />

      {canDevices && (
        <>
          <EndpointFleet />
          <EndpointSpotlight />
        </>
      )}

      <h2 className="pt-2 text-lg font-semibold">Threat Intelligence Center</h2>
      <ThreatBreakdown />
      {canDevices && <DomainIntelligence />}

      <div className="grid gap-4 xl:grid-cols-2">
        <ActivityTimeline alerts={s.recent_alerts} />
        <MitreCoverage alerts={feed.data?.items ?? []} />
      </div>
    </div>
  )
}
