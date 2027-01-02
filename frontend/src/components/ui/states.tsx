import { Inbox, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Alert } from './alert'

export const Loading = ({ what = 'data' }: { what?: string }) => (
  <div className="space-y-3 p-5" role="status">
    <span className="sr-only">Loading {what}…</span>
    {['w-2/5', 'w-full', 'w-11/12', 'w-4/5'].map((w) => <div key={w} className={`skeleton h-5 ${w}`} aria-hidden />)}
  </div>
)

export function ErrorState({ what = 'data', onRetry }: { what?: string; onRetry?: () => void }) {
  const { pathname } = useLocation()
  return (
    <div className="space-y-3 p-5">
      <Alert>Could not load {what}. Check your connection and permissions.</Alert>
      <div className="flex gap-4 text-sm text-electric">
        {onRetry && <button onClick={onRetry} className="hover:underline">Try again</button>}
        {pathname !== '/' && <Link to="/" className="hover:underline">Return to dashboard</Link>}
      </div>
    </div>
  )
}

export function EmptyState({ title, hint, children, icon: Icon = Inbox }: { title: string; hint?: string; children?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="px-6 py-8 text-center">
      <span className="mx-auto mb-3 grid size-10 place-items-center rounded-xl border border-border bg-white/5 text-faint" aria-hidden><Icon size={18} /></span>
      <p className="font-medium">{title}</p>
      {hint && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{hint}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}
