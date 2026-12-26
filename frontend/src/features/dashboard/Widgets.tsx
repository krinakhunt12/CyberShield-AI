import { Link } from 'react-router-dom'
import { SEVERITY_COLOR, SeverityBadge, SyntheticBadge } from '@/components/ui/badges'
import { EmptyState } from '@/components/ui/states'
import type { Alert, ConnectionRow, DashboardSummary, Device, Metric, ProcessRow, Severity } from '@/types/api'
import { timeAgo } from '@/utils/format'
import { Card } from './Cards'

const LEVEL_COLOR: Record<string, string> = { low: '#22c55e', moderate: '#f5b544', high: '#e052c2', critical: '#ef4444' }
const SEVS: Severity[] = ['critical', 'high', 'medium', 'low']

/** Generic arc gauge (270 degrees). */
export function Gauge({ value, label, color, size = 120, sub }: { value: number | null; label: string; color: string; size?: number; sub?: string }) {
  const r = 46, c = 2 * Math.PI * r, arc = c * 0.75
  const v = Math.max(0, Math.min(100, value ?? 0))
  return (
    <figure className="m-0 text-center" aria-label={`${label}: ${value == null ? 'no data' : `${v.toFixed(0)} percent`}`}>
      <svg viewBox="0 0 120 120" width={size} height={size} className="mx-auto">
        <g transform="rotate(135 60 60)" fill="none" strokeLinecap="round" strokeWidth="10">
          <circle cx="60" cy="60" r={r} stroke="#1c1a2b" strokeDasharray={`${arc} ${c}`} />
          <circle cx="60" cy="60" r={r} stroke={color} strokeDasharray={`${(arc * v) / 100} ${c}`} style={{ filter: `drop-shadow(0 0 6px ${color}88)`, transition: 'stroke-dasharray .6s' }} />
        </g>
        <text x="60" y="64" textAnchor="middle" fontSize="24" fontWeight="600" fill="#fff">{value == null ? '—' : v.toFixed(0)}</text>
        <text x="60" y="82" textAnchor="middle" fontSize="9" fill="#9a98b0">{sub ?? '%'}</text>
      </svg>
      <figcaption className="-mt-2 text-xs text-muted">{label}</figcaption>
    </figure>
  )
}

export function Sparkline({ values, color, height = 40, label }: { values: number[]; color: string; height?: number; label: string }) {
  if (values.length < 2) return <div className="text-xs text-muted">collecting…</div>
  const max = Math.max(1, ...values), w = 200
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${height - (v / max) * (height - 4) - 2}`)
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full" style={{ height }} role="img" aria-label={label} preserveAspectRatio="none">
      <polygon points={`0,${height} ${pts.join(' ')} ${w},${height}`} fill={color} opacity=".15" />
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}

/** Hero: fleet risk ring + open alerts by severity + device coverage. */
export function PostureHero({ s }: { s: DashboardSummary }) {
  const { score, level } = s.highest_device_risk
  const color = LEVEL_COLOR[level] ?? '#8b5cf6'
  const r = 78, c = 2 * Math.PI * r
  const openTotal = Math.max(1, SEVS.reduce((n, k) => n + (s.alerts.by_severity_open[k] ?? 0), 0))
  const onlinePct = s.devices.total ? Math.round((s.devices.online / s.devices.total) * 100) : 0
  return (
    <section className="glass relative overflow-hidden p-6" aria-labelledby="posture-h">
      <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full opacity-30 blur-3xl" style={{ background: color }} aria-hidden />
      <h2 id="posture-h" className="relative text-xl font-medium">Security posture</h2>
      <div className="relative mt-4 flex flex-wrap items-center gap-8">
        <svg viewBox="0 0 200 200" className="size-52 shrink-0" role="img" aria-label={`Highest device risk ${score} of 100, level ${level}`}>
          <g transform="rotate(-90 100 100)" fill="none" strokeWidth="14" strokeLinecap="round">
            <circle cx="100" cy="100" r={r} stroke="#1c1a2b" />
            <circle cx="100" cy="100" r={r} stroke={color} strokeDasharray={`${(c * score) / 100} ${c}`} style={{ filter: `drop-shadow(0 0 10px ${color})`, transition: 'stroke-dasharray .8s' }} />
          </g>
          {Array.from({ length: 40 }, (_, i) => (
            <line key={i} x1="100" y1="12" x2="100" y2="18" stroke="#2a2740" strokeWidth="1.5" transform={`rotate(${i * 9} 100 100)`} />
          ))}
          <text x="100" y="104" textAnchor="middle" fontSize="44" fontWeight="700" fill="#fff">{score}</text>
          <text x="100" y="128" textAnchor="middle" fontSize="12" fill={color} className="capitalize">{level} risk</text>
        </svg>
        <div className="min-w-60 flex-1 space-y-5">
          <div>
            <div className="mb-2 flex justify-between text-xs text-muted"><span>Open alerts by severity</span><span>{s.alerts.open} open</span></div>
            <div className="flex h-3 overflow-hidden rounded-full bg-white/5" role="img" aria-label="Open alerts by severity">
              {SEVS.map((k) => { const n = s.alerts.by_severity_open[k] ?? 0; return n > 0 && <div key={k} style={{ width: `${(n / openTotal) * 100}%`, background: SEVERITY_COLOR[k] }} title={`${k}: ${n}`} /> })}
            </div>
            <ul className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
              {SEVS.map((k) => <li key={k} className="rounded-lg bg-white/5 py-2"><div className="text-lg font-semibold" style={{ color: SEVERITY_COLOR[k] }}>{s.alerts.by_severity_open[k] ?? 0}</div><div className="capitalize text-muted">{k}</div></li>)}
            </ul>
          </div>
          <div>
            <div className="mb-2 flex justify-between text-xs text-muted"><span>Agent coverage</span><span>{s.devices.online}/{s.devices.total} online</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-violet to-pink" style={{ width: `${onlinePct}%` }} /></div>
          </div>
        </div>
      </div>
      <p className="relative mt-4 text-xs text-muted">Ring = highest device risk. Risk is a capped sum of open-alert weights (critical 40 · high 25 · medium 10 · low 3): a transparent heuristic, not a probability.</p>
    </section>
  )
}

/** Live view of one device: gauges, trend lines, identity. */
export function DevicePulse({ device, metrics }: { device: Device; metrics: Metric[] }) {
  const last = metrics[metrics.length - 1]
  const net = metrics.slice(1).map((m, i) => { const p = metrics[i]; return p ? Math.max(0, m.net_bytes_recv - p.net_bytes_recv) / 1024 : 0 })
  return (
    <Card title="Live device pulse" sub={device.hostname}>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className={`size-2 rounded-full ${device.online ? 'bg-success shadow-[0_0_8px_#22c55e]' : 'bg-muted'}`} aria-hidden />
        {device.online ? 'online' : 'offline'} · heartbeat {timeAgo(device.last_heartbeat_at)} · agent {device.agent_version} · {device.ip_address || 'no IP'} {device.is_synthetic && <SyntheticBadge />}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Gauge value={device.cpu_percent} label="CPU" color="#8b5cf6" />
        <Gauge value={device.ram_percent} label="Memory" color="#ec4899" />
        <Gauge value={device.disk_percent} label="Disk" color="#f5b544" />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div><div className="mb-1 text-xs text-muted">CPU trend ({metrics.length} samples)</div><Sparkline values={metrics.map((m) => m.cpu_percent)} color="#8b5cf6" label="CPU trend" /></div>
        <div><div className="mb-1 text-xs text-muted">Network received (KB per sample){last ? '' : ''}</div><Sparkline values={net} color="#22c55e" label="Network received trend" /></div>
      </div>
    </Card>
  )
}

export function TopProcesses({ processes }: { processes: ProcessRow[] }) {
  const top = [...processes].sort((a, b) => b.cpu_percent - a.cpu_percent || b.memory_percent - a.memory_percent).slice(0, 8)
  const maxMem = Math.max(1, ...top.map((p) => p.memory_percent))
  return (
    <Card title="Top processes" sub="latest snapshot">
      {top.length === 0 ? <EmptyState title="No process snapshot yet" /> : (
        <ul className="space-y-3">{top.map((p) => (
          <li key={p.pid} title={p.exe_path ?? ''}>
            <div className="flex justify-between text-sm"><span className="truncate">{p.name} <span className="text-xs text-muted">pid {p.pid}</span></span><span className="text-xs text-muted">CPU {p.cpu_percent}% · MEM {p.memory_percent}%</span></div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-violet to-pink" style={{ width: `${(p.memory_percent / maxMem) * 100}%` }} /></div>
          </li>))}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">Names, PIDs and paths only. Command lines are never collected.</p>
    </Card>
  )
}

export function NetworkActivity({ connections }: { connections: ConnectionRow[] }) {
  const byProc = new Map<string, number>(), byState = new Map<string, number>(), remotes = new Set<string>()
  for (const c of connections) {
    byProc.set(c.process_name ?? 'unattributed', (byProc.get(c.process_name ?? 'unattributed') ?? 0) + 1)
    byState.set(c.state || 'n/a', (byState.get(c.state || 'n/a') ?? 0) + 1)
    if (c.remote_addr) remotes.add(c.remote_addr)
  }
  const top = [...byProc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
  const max = Math.max(1, ...top.map(([, n]) => n))
  const states = [...byState.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
  return (
    <Card title="Network activity" sub="connection metadata">
      {connections.length === 0 ? <EmptyState title="No connection snapshot yet" /> : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-2 text-center">
            {[['Connections', connections.length], ['Remote hosts', remotes.size], ['Processes', byProc.size]].map(([k, v]) => <div key={k} className="rounded-lg bg-white/5 py-2"><div className="text-lg font-semibold">{v}</div><div className="text-xs text-muted">{k}</div></div>)}
          </div>
          <ul className="space-y-2">{top.map(([n, v]) => (
            <li key={n} className="flex items-center gap-3 text-sm"><span className="w-32 truncate">{n}</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-violet" style={{ width: `${(v / max) * 100}%` }} /></div><span className="w-8 text-right text-xs text-muted">{v}</span></li>))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">{states.map(([k, v]) => <span key={k} className="rounded-full bg-white/10 px-2.5 py-1 text-xs">{k} · {v}</span>)}</div>
        </>
      )}
    </Card>
  )
}

export function ActivityFeed({ alerts }: { alerts: Alert[] }) {
  return (
    <Card title="Activity timeline">
      {alerts.length === 0 ? <EmptyState title="No activity yet" hint="Detections and status changes appear here." /> : (
        <ol className="relative space-y-5 border-l border-border pl-5">
          {alerts.slice(0, 8).map((a) => (
            <li key={a.id} className="relative">
              <span className="absolute -left-[27px] top-1 size-3 rounded-full ring-4 ring-card" style={{ background: SEVERITY_COLOR[a.severity] }} aria-hidden />
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted"><span>{timeAgo(a.created_at)}</span><SeverityBadge severity={a.severity} />{a.is_synthetic && <SyntheticBadge />}</div>
              <Link to={`/alerts?open=${a.id}`} className="mt-1 block text-sm hover:underline">{a.title}</Link>
              <div className="text-xs text-muted">{a.device_hostname ?? '—'} · {a.rule_id}</div>
            </li>))}
        </ol>
      )}
    </Card>
  )
}

export function MitreCoverage({ alerts }: { alerts: Alert[] }) {
  const counts = new Map<string, number>()
  for (const a of alerts) for (const t of a.mitre) counts.set(t, (counts.get(t) ?? 0) + 1)
  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1])
  return (
    <Card title="MITRE ATT&CK techniques" sub="recent alerts">
      {rows.length === 0 ? <EmptyState title="No techniques observed" /> : (
        <div className="flex flex-wrap gap-2">{rows.map(([t, n]) => (
          <a key={t} href={`https://attack.mitre.org/techniques/${t.replace('.', '/')}/`} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-border bg-card-2 px-3 py-2 text-xs hover:border-violet">
            <span className="font-mono text-violet">{t}</span> <span className="text-muted">×{n}</span>
          </a>))}
        </div>
      )}
    </Card>
  )
}

/** 24-cell heat strip of alert volume per hour. */
export function HourStrip({ data }: { data: DashboardSummary['alerts_by_hour'] }) {
  const totals = data.map((h) => h.low + h.medium + h.high + h.critical)
  const max = Math.max(1, ...totals)
  return (
    <div role="img" aria-label="Alert volume per hour for the last 24 hours">
      <div className="flex gap-[3px]">{totals.map((n, i) => <div key={i} className="h-8 flex-1 rounded" title={`${new Date(data[i]?.hour ?? '').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: ${n}`} style={{ background: n === 0 ? '#14131f' : `rgba(236,72,153,${0.25 + (n / max) * 0.75})` }} />)}</div>
      <div className="mt-1 flex justify-between text-[10px] text-muted"><span>24 h ago</span><span>now</span></div>
    </div>
  )
}
