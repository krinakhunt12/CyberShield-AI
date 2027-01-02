import { AlertOctagon, AlertTriangle, Info, ShieldAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { label } from '@/utils/format'

export const SEVERITY_COLOR = { low: '#38bdf8', medium: '#f59e0b', high: '#ec4899', critical: '#ef4444' } as const
export const SEVERITY_ICON = { low: Info, medium: AlertTriangle, high: ShieldAlert, critical: AlertOctagon } as const

/** Severity is conveyed by icon and text, never by colour alone. */
export function SeverityBadge({ severity }: { severity: keyof typeof SEVERITY_COLOR }) {
  const Icon = SEVERITY_ICON[severity]
  const color = SEVERITY_COLOR[severity]
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize" style={{ borderColor: `${color}55`, background: `${color}14` }}>
      <Icon size={12} style={{ color }} aria-hidden />
      {severity}
    </span>
  )
}

const STATUS_DOT: Record<string, string> = {
  new: 'bg-amber', acknowledged: 'bg-pink', investigating: 'bg-violet', resolved: 'bg-success', false_positive: 'bg-faint',
  approved: 'bg-success', unapproved: 'bg-amber', blocked: 'bg-critical', online: 'bg-success pulse-dot', offline: 'bg-faint', revoked: 'bg-critical',
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-border bg-white/5 px-2.5 py-0.5 text-xs capitalize">
      <span className={cn('size-1.5 rounded-full', STATUS_DOT[status] ?? 'bg-faint')} aria-hidden />
      {label(status)}
    </span>
  )
}

export function SyntheticBadge() {
  return (
    <span className="rounded-full border border-amber/40 bg-amber/10 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-amber" title="Invented demo data, not real monitoring">
      SYNTHETIC
    </span>
  )
}

export function RiskMeter({ score, level }: { score: number; level: string }) {
  const filled = Math.round(score / 10)
  return (
    <div className="flex items-center gap-2" title={`Risk score ${score}/100 (${level}). A heuristic, not a probability.`}>
      <div className="flex gap-[2px]" aria-hidden>
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={cn('h-3 w-1.5 rounded-sm', i < filled ? 'bg-gradient-to-b from-violet to-pink' : 'bg-white/10')} />
        ))}
      </div>
      <span className="whitespace-nowrap text-xs capitalize text-muted">{score} · {level}</span>
    </div>
  )
}

/** Compact utilisation bar. Shows a dash when the agent has not reported a value. */
export function UsageBar({ value, name }: { value: number | null; name: string }) {
  if (value == null) return <span className="text-faint" aria-label={`${name}: no data`}>—</span>
  return (
    <div className="flex items-center gap-2" aria-label={`${name}: ${value.toFixed(0)}%`}>
      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/10" aria-hidden>
        <div className={cn('h-full rounded-full', value >= 90 ? 'bg-critical' : value >= 75 ? 'bg-amber' : 'bg-violet')} style={{ width: `${Math.min(100, value)}%` }} />
      </div>
      <span className="text-xs text-muted">{value.toFixed(0)}%</span>
    </div>
  )
}
