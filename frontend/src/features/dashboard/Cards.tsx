import { useState, type ReactNode } from 'react'
import { SEVERITY_COLOR } from '@/components/ui/badges'
import { EmptyState } from '@/components/ui/states'
import type { AlertStatus, DashboardSummary, Severity } from '@/types/api'
import { label } from '@/utils/format'

export function Card({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="glass p-6">
      <h2 className="mb-4 text-xl font-medium">{title} {sub && <span className="text-sm text-muted">({sub})</span>}</h2>
      {children}
    </section>
  )
}

const SEVERITIES: Severity[] = ['low', 'medium', 'high', 'critical']

export function AlertsBySeverity({ data }: { data: DashboardSummary['alerts_by_hour'] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...data.map((h) => SEVERITIES.reduce((n, s) => n + h[s], 0)))
  const total = data.reduce((n, h) => n + SEVERITIES.reduce((m, s) => m + h[s], 0), 0)
  const hovered = hover === null ? null : data[hover]
  return (
    <Card title="Alerts by severity" sub="last 24 h">
      <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Legend">
        {SEVERITIES.map((s) => <li key={s} className="flex items-center gap-1.5 capitalize"><span className="size-2.5 rounded-full" style={{ background: SEVERITY_COLOR[s] }} />{s}</li>)}
      </ul>
      {total === 0 ? <EmptyState title="No alerts in the last 24 hours" hint="Alerts appear here when detection rules fire on agent telemetry." /> : (
        <div className="relative flex h-56 items-end gap-[5px]" role="img" aria-label={`Stacked bar chart of ${total} alerts per hour by severity`}>
          {data.map((h, i) => (
            <div key={h.hour} className="flex h-full flex-1 flex-col-reverse rounded-full bg-white/[0.04]" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              {SEVERITIES.map((s) => h[s] > 0 && <div key={s} className="w-full rounded-full" style={{ height: `${(h[s] / max) * 100}%`, background: SEVERITY_COLOR[s], marginTop: 2 }} />)}
            </div>
          ))}
          {hovered && (
            <div className="pointer-events-none absolute left-1/2 top-2 z-10 w-44 -translate-x-1/2 rounded-xl border border-border bg-black/90 p-3 text-xs shadow-xl">
              <div className="mb-2 text-muted">{new Date(hovered.hour).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
              {SEVERITIES.map((s) => <div key={s} className="flex justify-between py-0.5 capitalize"><span>{s}</span><span>{hovered[s]}</span></div>)}
            </div>
          )}
        </div>
      )}
      <div className="mt-3 flex justify-between text-xs text-muted"><span>24 h ago</span><span>now</span></div>
    </Card>
  )
}

const SLOTS = [[0, 0], [40, -118], [-150, -18], [-125, 92], [-10, 112], [140, 88], [160, -52], [-95, -118], [90, -2]] as const
const PALETTE = ['#e052c2', '#8b5cf6', '#7c3aed', '#d946ef', '#f5b544', '#c026d3']

export function CategoryOrbit({ data }: { data: Record<string, number> }) {
  const items = Object.entries(data).sort((a, b) => b[1] - a[1]).slice(0, SLOTS.length)
  const max = Math.max(1, ...items.map(([, v]) => v))
  return (
    <Card title="Threat categories" sub="last 14 days">
      {items.length === 0 ? <EmptyState title="No threats detected" hint="Categories (USB, process, network, resource) show up as detections occur." /> : (
        <>
          <svg viewBox="-260 -170 520 340" className="mx-auto h-72 w-full" role="img" aria-label="Orbit chart of alert counts per category">
            {[240, 170, 95].map((rx, i) => <ellipse key={rx} rx={rx} ry={[150, 100, 55][i]} fill="none" stroke="#2a2740" />)}
            {items.map(([name, value], i) => {
              const r = 22 + (value / max) * 24
              const [x, y] = SLOTS[i] ?? [0, 0]
              const color = PALETTE[i % PALETTE.length]
              return (
                <g key={name} transform={`translate(${x} ${y})`}>
                  <circle r={r} fill="#06060b" stroke={color} strokeWidth="5" />
                  <text textAnchor="middle" dy="0.1em" fontSize="14" fill="#fff"><title>{`${name}: ${value}`}</title>{value}</text>
                  <text textAnchor="middle" dy="2.2em" fontSize="9" fill="#9a98b0" className="capitalize">{name}</text>
                </g>
              )
            })}
          </svg>
        </>
      )}
    </Card>
  )
}

const STATUS_COLORS: Record<AlertStatus, string> = { new: '#f59e0b', acknowledged: '#ec4899', investigating: '#8b5cf6', resolved: '#22c55e', false_positive: '#64748b' }

export function StatusTicks({ by }: { by: Record<AlertStatus, number> }) {
  const entries = (Object.keys(STATUS_COLORS) as AlertStatus[]).map((k) => [k, by[k] ?? 0] as const)
  const total = entries.reduce((n, [, v]) => n + v, 0)
  const ticks = entries.flatMap(([k, v]) => {
    const n = total === 0 ? 0 : v === 0 ? 0 : Math.max(2, Math.round((v / total) * 80))
    return Array.from({ length: n }, (_, i) => ({ k, head: i === 0 }))
  })
  return (
    <Card title="Alert status" sub="last 14 days">
      {total === 0 ? <EmptyState title="Nothing to triage" hint="New alerts move through New → Acknowledged → Investigating → Resolved." /> : (
        <div className="flex h-36 items-end gap-[3px]" role="img" aria-label="Alert counts by status">
          {ticks.map((t, i) => <div key={i} className="flex-1 rounded-full" style={{ background: STATUS_COLORS[t.k], height: t.head ? '100%' : '55%' }} />)}
        </div>
      )}
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
        {entries.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between"><dt className="flex items-center gap-2 capitalize"><span className="size-3 rounded-full" style={{ background: STATUS_COLORS[k] }} />{label(k)}</dt><dd className="font-medium">{v}</dd></div>
        ))}
      </dl>
    </Card>
  )
}
