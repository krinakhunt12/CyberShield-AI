import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { SEVERITY_COLOR, SEVERITY_ICON } from '@/components/ui/badges'
import { Panel } from '@/components/ui/panel'
import { EmptyState } from '@/components/ui/states'
import type { DashboardSummary, Severity } from '@/types/api'

const STACK: Severity[] = ['low', 'medium', 'high', 'critical']
const RANKED: Severity[] = ['critical', 'high', 'medium', 'low']
export const CATEGORY_COLOR: Record<string, string> = { process: '#8b5cf6', network: '#38bdf8', usb: '#ec4899', resource: '#f59e0b' }
const tooltip = { background: '#161625', border: '1px solid #25253a', borderRadius: 12, fontSize: 12 }
const hourLabel = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export function ThreatTimeline({ data }: { data: DashboardSummary['alerts_by_hour'] }) {
  const [range, setRange] = useState(24)
  const rows = data.slice(-range).map((h) => ({ ...h, time: hourLabel(h.hour) }))
  const total = rows.reduce((n, h) => n + STACK.reduce((m, s) => m + h[s], 0), 0)
  return (
    <Panel title="Threat activity timeline" eyebrow={`Alerts per hour · last ${range} h`} className="lg:col-span-2" actions={
      <div role="group" aria-label="Time range" className="flex rounded-lg border border-border p-0.5">
        {[6, 12, 24].map((r) => <button key={r} onClick={() => setRange(r)} aria-pressed={range === r} className={`rounded-md px-2.5 py-1 text-xs ${range === r ? 'bg-violet/25 text-fg' : 'text-muted hover:text-fg'}`}>{r}h</button>)}
      </div>
    }>
      {total === 0 ? <EmptyState title={`No alerts in the last ${range} hours`} hint="Alerts appear here when detection rules fire on agent telemetry." /> : (
        <>
          <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs capitalize text-muted" aria-label="Legend">
            {STACK.map((s) => <li key={s} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: SEVERITY_COLOR[s] }} aria-hidden />{s}</li>)}
          </ul>
          <div className="h-60" role="img" aria-label={`Stacked bar chart of ${total} alerts per hour by severity`}>
            <ResponsiveContainer>
              <BarChart data={rows} margin={{ left: -20, right: 4 }}>
                <CartesianGrid stroke="#25253a" strokeDasharray="3 6" vertical={false} />
                <XAxis dataKey="time" stroke="#8a8aa3" fontSize={11} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis stroke="#8a8aa3" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={tooltip} cursor={{ fill: 'rgba(139,92,246,0.08)' }} />
                {STACK.map((s) => <Bar key={s} dataKey={s} name={s} stackId="sev" fill={SEVERITY_COLOR[s]} maxBarSize={22} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Panel>
  )
}

export function ThreatDistribution({ data }: { data: Record<string, number> }) {
  const [active, setActive] = useState<string | null>(null)
  const rows = Object.entries(data).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }))
  const total = rows.reduce((n, r) => n + r.value, 0)
  const shown = rows.find((r) => r.name === active)
  return (
    <Panel title="Threat distribution" eyebrow="By category · last 14 days">
      {total === 0 ? <EmptyState title="No threats detected" hint="Categories (USB, process, network, resource) show up as detections occur." /> : (
        <div className="space-y-4">
          <div className="relative h-44" role="img" aria-label={`Donut chart: ${rows.map((r) => `${r.name} ${r.value}`).join(', ')}`}>
            <ResponsiveContainer>
              <PieChart>
                <Pie data={rows} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="92%" paddingAngle={2} stroke="none">
                  {rows.map((r) => <Cell key={r.name} fill={CATEGORY_COLOR[r.name] ?? '#a78bfa'} fillOpacity={!active || active === r.name ? 1 : 0.3} />)}
                </Pie>
                <Tooltip contentStyle={tooltip} itemStyle={{ color: '#f8fafc' }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
              <span className="text-3xl font-semibold">{shown?.value ?? total}</span>
              <span className="eyebrow">{shown?.name ?? 'alerts'}</span>
            </div>
          </div>
          <ul className="space-y-1">
            {rows.map((r) => (
              <li key={r.name} tabIndex={0} onMouseEnter={() => setActive(r.name)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(r.name)} onBlur={() => setActive(null)}
                className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-white/5">
                <span className="size-2.5 rounded-sm" style={{ background: CATEGORY_COLOR[r.name] ?? '#a78bfa' }} aria-hidden />
                <span className="flex-1 capitalize">{r.name}</span><span className="text-muted">{r.value}</span><span className="w-10 text-right text-xs text-faint">{Math.round((r.value / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  )
}

export function SeverityChart({ data }: { data: Record<string, number> }) {
  const navigate = useNavigate()
  const total = RANKED.reduce((n, s) => n + (data[s] ?? 0), 0)
  return (
    <Panel title="Alert severity" eyebrow="Open alerts · last 14 days">
      <ul className="space-y-3">
        {RANKED.map((s) => {
          const n = data[s] ?? 0, pct = total ? Math.round((n / total) * 100) : 0
          const Icon = SEVERITY_ICON[s]
          return (
            <li key={s}>
              <button onClick={() => navigate(`/alerts?severity=${s}`)} aria-label={`${s}: ${n} open, ${pct}%`} className="w-full rounded-lg p-1.5 text-left hover:bg-white/5">
                <span className="mb-1.5 flex items-center gap-2 text-sm"><Icon size={14} style={{ color: SEVERITY_COLOR[s] }} aria-hidden /><span className="flex-1 capitalize">{s}</span><span className="font-semibold">{n}</span><span className="w-10 text-right text-xs text-faint">{pct}%</span></span>
                <span className="block h-2 overflow-hidden rounded-full bg-white/5"><span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: SEVERITY_COLOR[s] }} /></span>
              </button>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
