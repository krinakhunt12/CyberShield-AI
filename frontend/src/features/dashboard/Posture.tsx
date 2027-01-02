import { Activity, AlertTriangle, CheckCircle2, Monitor, ShieldAlert, ShieldCheck, WifiOff, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { DashboardSummary } from '@/types/api'

const LEVEL_COLOR: Record<string, string> = { low: '#22c55e', moderate: '#f59e0b', high: '#ec4899', critical: '#ef4444' }
const LEVEL_TEXT: Record<string, string> = {
  low: 'No device currently carries significant open-alert weight.',
  moderate: 'At least one device has open alerts worth reviewing.',
  high: 'At least one device has serious unresolved alerts.',
  critical: 'At least one device needs immediate investigation.',
}
const SEGMENTS = 48

export function SecurityPosture({ s }: { s: DashboardSummary }) {
  const { score, level } = s.highest_device_risk
  const none = s.devices.total === 0
  const color = none ? '#8a8aa3' : (LEVEL_COLOR[level] ?? '#8b5cf6')
  const lit = none ? 0 : Math.round((score / 100) * SEGMENTS)
  const side: [string, number, string, string, LucideIcon, string][] = [
    ['Critical alerts', s.alerts.critical_open, 'open', '/alerts?severity=critical', ShieldAlert, '#ef4444'],
    ['High-risk alerts', s.alerts.by_severity_open.high ?? 0, 'open', '/alerts?severity=high', AlertTriangle, '#ec4899'],
    ['Protected devices', s.devices.online, 'agent reporting now', '/devices', ShieldCheck, '#22c55e'],
    ['Offline devices', s.devices.offline, 'not reporting', '/devices', WifiOff, '#a1a1b5'],
  ]
  return (
    <section className="glass enter relative overflow-hidden p-6" aria-labelledby="posture-h">
      <div className="pointer-events-none absolute -left-20 -top-28 size-96 rounded-full bg-violet/20 blur-3xl" aria-hidden />
      <div className="relative grid items-center gap-8 lg:grid-cols-[auto_1fr]">
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-8">
          <svg viewBox="0 0 220 220" className="size-56 shrink-0" role="img" aria-label={none ? 'Security posture: no devices, no data' : `Highest device risk ${score} of 100, level ${level}`}>
            <defs><linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8b5cf6" /><stop offset="1" stopColor={color} /></linearGradient></defs>
            {Array.from({ length: SEGMENTS }, (_, i) => (
              <rect key={i} x="107.5" y="8" width="5" height="20" rx="2.5" transform={`rotate(${(i * 360) / SEGMENTS} 110 110)`} fill={i < lit ? 'url(#ring)' : '#25253a'} />
            ))}
            <circle cx="110" cy="110" r="70" fill="none" stroke="#25253a" />
            <text x="110" y="118" textAnchor="middle" fontSize="54" fontWeight="700" fill="var(--color-fg)">{none ? '—' : score}</text>
            <text x="110" y="142" textAnchor="middle" fontSize="11" fill="#8a8aa3">of 100 risk</text>
          </svg>
          <div className="max-w-56 text-center sm:text-left">
            <h2 id="posture-h" className="eyebrow">Security posture</h2>
            <p className="mt-1 text-2xl font-semibold capitalize" style={{ color }}>{none ? 'No data' : `${level} risk`}</p>
            <p className="mt-1 text-sm text-muted">{none ? 'Enroll a device to start measuring.' : LEVEL_TEXT[level]}</p>
          </div>
        </div>
        <ul className="grid grid-cols-2 gap-3">
          {side.map(([name, value, sub, to, Icon, accent]) => (
            <li key={name}>
              <Link to={to} className="lift block rounded-2xl border border-border bg-bg-2/70 p-4">
                <span className="flex items-center gap-2 text-xs text-muted"><Icon size={14} style={{ color: accent }} aria-hidden />{name}</span>
                <span className="mt-2 block text-3xl font-semibold">{value}</span>
                <span className="text-xs text-faint">{sub}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <p className="relative mt-5 text-xs text-faint">The ring shows the highest device risk (higher is worse). Risk is a capped sum of open-alert weights (critical 40 · high 25 · medium 10 · low 3): a documented heuristic, not a calibrated probability.</p>
    </section>
  )
}

function Spark({ values, color, label }: { values: number[]; color: string; label: string }) {
  const max = Math.max(1, ...values), w = 200, h = 28
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * w},${h - (v / max) * (h - 4) - 2}`).join(' ')
  return (
    <figure className="m-0 mt-3">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-7 w-full" role="img" aria-label={label}>
        <polygon points={`0,${h} ${pts} ${w},${h}`} fill={color} opacity=".12" />
        <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="mt-1 text-[10px] text-faint">{label}</figcaption>
    </figure>
  )
}

export function MetricCard({ icon: Icon, label, value, note, accent, spark, sparkLabel }: {
  icon: LucideIcon; label: string; value: number; note: string; accent: string; spark?: number[] | undefined; sparkLabel?: string
}) {
  return (
    <div className="glass lift enter p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="grid size-9 place-items-center rounded-xl" style={{ background: `${accent}1f`, color: accent }}><Icon size={17} aria-hidden /></span>
        <span className="size-1.5 rounded-full" style={{ background: accent }} aria-hidden />
      </div>
      {/* keyed so a changed value fades in; no intermediate numbers are invented */}
      <div key={value} className="enter text-3xl font-semibold leading-none">{value}</div>
      <div className="mt-2 text-sm font-medium">{label}</div>
      <div className="text-xs text-faint">{note}</div>
      {spark && spark.some((v) => v > 0) && <Spark values={spark} color={accent} label={sparkLabel ?? label} />}
    </div>
  )
}

export function MetricGrid({ s }: { s: DashboardSummary }) {
  const all = s.alerts_by_hour.map((h) => h.low + h.medium + h.high + h.critical)
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-6">
      <MetricCard icon={Monitor} label="Total Endpoints" value={s.devices.total} note="Active registrations" accent="#8b5cf6" />
      <MetricCard icon={Activity} label="Online Devices" value={s.devices.online} note="Heartbeat received" accent="#22c55e" />
      <MetricCard icon={WifiOff} label="Offline Devices" value={s.devices.offline} note="No recent heartbeat" accent="#a1a1b5" />
      <MetricCard icon={AlertTriangle} label="Open Security Alerts" value={s.alerts.open} note="Created in last 14 days" accent="#f59e0b" spark={all} sparkLabel="New alerts per hour, 24 h" />
      <MetricCard icon={ShieldAlert} label="Critical Threats" value={s.alerts.critical_open} note="Critical and still open" accent="#ef4444" spark={s.alerts_by_hour.map((h) => h.critical)} sparkLabel="New critical per hour, 24 h" />
      <MetricCard icon={CheckCircle2} label="Resolved Alerts" value={s.alerts.resolved} note="Incl. false positives · 14 d" accent="#38bdf8" />
    </div>
  )
}
