import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { SEVERITY_COLOR } from '@/components/ui/badges'
import { Bars } from '@/components/ui/bars'
import { Panel } from '@/components/ui/panel'
import { EmptyState, ErrorState, Loading, PageHeader } from '@/components/ui/states'
import { Row, Table } from '@/components/ui/table'
import { useAlertFeed } from '@/features/dashboard/data'
import { api } from '@/services/api'
import { hasPermission, useAuth } from '@/stores/auth'
import type { IntelligenceSummary } from '@/types/api'
import { label } from '@/utils/format'
import { ThreatBreakdown } from './Breakdown'
import { DomainIntelligence } from './Domains'
import { MitreCoverage } from './Mitre'

const STACK = ['low', 'medium', 'high', 'critical'] as const
const named = (record: Record<string, number>) => Object.entries(record).map(([name, count]) => ({ name: label(name), count })).sort((a, b) => b.count - a.count)

function change(now: number, before: number) {
  if (!before) return now ? 'No alerts in the previous period to compare' : 'No alerts in either period'
  const pct = Math.round(((now - before) / before) * 100)
  return pct === 0 ? 'Same as previous period' : `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs previous period (${before})`
}

function Trends() {
  const [days, setDays] = useState(30)
  const q = useQuery({ queryKey: ['alerts', 'intelligence', days], queryFn: () => api<IntelligenceSummary>(`/intelligence/summary?days=${days}`), refetchInterval: 30_000 })
  const s = q.data
  return (
    <>
      <Panel title="Alert trend" eyebrow={s ? `${s.total} alerts · ${s.open} open · ${change(s.total, s.previous_total)}` : 'Daily alerts'} actions={
        <div role="group" aria-label="Period" className="flex rounded-lg border border-border p-0.5">
          {[7, 30, 90].map((d) => <button key={d} onClick={() => setDays(d)} aria-pressed={days === d} className={`rounded-md px-2.5 py-1 text-xs ${days === d ? 'bg-violet/25 text-fg' : 'text-muted hover:text-fg'}`}>{d} days</button>)}
        </div>
      }>
        {q.isPending ? <Loading what="trend" /> : q.isError ? <ErrorState what="trend" onRetry={() => void q.refetch()} /> : q.data.total === 0 ? <EmptyState title={`No alerts in the last ${days} days`} /> : (
          <div className="h-64" role="img" aria-label={`Daily alerts by severity for the last ${days} days, ${q.data.total} in total`}>
            <ResponsiveContainer>
              <BarChart data={q.data.daily} margin={{ left: -20 }}>
                <CartesianGrid stroke="#25253a" strokeDasharray="3 6" vertical={false} />
                <XAxis dataKey="date" stroke="#8a8aa3" fontSize={11} tickLine={false} axisLine={false} minTickGap={24} tickFormatter={(d: string) => d.slice(5)} />
                <YAxis stroke="#8a8aa3" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ background: '#161625', border: '1px solid #25253a', borderRadius: 12, fontSize: 12 }} cursor={{ fill: 'rgba(139,92,246,0.08)' }} />
                {STACK.map((k) => <Bar key={k} dataKey={k} stackId="s" fill={SEVERITY_COLOR[k]} maxBarSize={26} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <p className="mt-2 text-xs text-faint">Days are in UTC.</p>
      </Panel>
      {s && (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {([['By severity', named(s.by_severity)], ['By category', named(s.by_category)], ['By status', named(s.by_status)]] as const).map(([title, rows]) => (
              <Panel key={title} title={title} eyebrow={`Last ${days} days`}>{rows.length ? <Bars rows={rows} /> : <EmptyState title="No alerts" />}</Panel>
            ))}
            <Panel title="Endpoints with open alerts" eyebrow={`Last ${days} days`}>
              {s.top_devices.length === 0 ? <EmptyState title="None" /> : <ul className="space-y-2 text-sm">{s.top_devices.map((d) => <li key={d.id} className="flex justify-between gap-3"><Link to={`/devices/${d.id}`} className="truncate hover:underline">{d.hostname}</Link><span className="text-muted">{d.open_alerts}</span></li>)}</ul>}
            </Panel>
          </div>
          <Panel title="Detection rules" eyebrow="What this system can detect" flush>
            <Table cols={['Rule', 'Detects', 'Category', 'MITRE', `Alerts (${days} d)`]}>
              {s.rules.map((r) => (
                <Row key={r.id}>
                  <td className="px-4 py-2 font-mono text-xs text-electric">{r.id}</td><td className="px-4 py-2">{r.name}</td>
                  <td className="px-4 py-2 capitalize text-muted">{r.category}</td><td className="px-4 py-2 font-mono text-xs text-muted">{r.mitre.join(', ')}</td>
                  <td className="px-4 py-2 font-semibold">{r.count}</td>
                </Row>
              ))}
            </Table>
          </Panel>
        </>
      )}
    </>
  )
}

export function IntelligencePage() {
  const canDevices = useAuth((s) => hasPermission(s.user, 'devices:read'))
  const feed = useAlertFeed()
  return (
    <div className="space-y-4">
      <PageHeader title="Threat Intelligence" subtitle="Analysis of this installation's own detections and destinations. No external threat feed is connected." />
      <Trends />
      <ThreatBreakdown />
      {canDevices && <DomainIntelligence />}
      <MitreCoverage alerts={feed.data?.items ?? []} />
    </div>
  )
}
