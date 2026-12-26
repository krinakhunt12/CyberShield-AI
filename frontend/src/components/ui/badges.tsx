import { cn } from '@/lib/utils'
import { label } from '@/utils/format'

export const SEVERITY_COLOR = { low: '#8d8aa3', medium: '#f5b544', high: '#e052c2', critical: '#ef4444' } as const

export function SeverityBadge({ severity }: { severity: keyof typeof SEVERITY_COLOR }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium capitalize">
      <span className="size-2 rounded-full" style={{ background: SEVERITY_COLOR[severity] }} aria-hidden />
      {severity}
    </span>
  )
}

const STATUS_DOT: Record<string, string> = {
  new: 'bg-amber', acknowledged: 'bg-pink', investigating: 'bg-violet', resolved: 'bg-success', false_positive: 'bg-muted',
  approved: 'bg-success', unapproved: 'bg-amber', blocked: 'bg-critical', online: 'bg-success', offline: 'bg-muted', revoked: 'bg-critical',
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-white/10 px-3 py-1 text-xs capitalize">
      <span className={cn('size-2 rounded-full', STATUS_DOT[status] ?? 'bg-muted')} aria-hidden />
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
  const filled = Math.round(score / 5)
  return (
    <div className="flex items-center gap-2" title={`Risk score ${score}/100 (${level}). A heuristic, not a probability.`}>
      <div className="flex items-center gap-[2px]" aria-hidden>
        {Array.from({ length: 20 }, (_, i) => (
          <span key={i} className={cn('h-3.5 w-1 -skew-x-12 rounded-sm', i < filled ? 'bg-gradient-to-b from-violet to-pink' : 'bg-white/10')} />
        ))}
      </div>
      <span className="text-xs text-muted">{score} · {level}</span>
    </div>
  )
}
