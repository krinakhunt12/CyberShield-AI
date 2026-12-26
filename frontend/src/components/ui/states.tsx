import type { ReactNode } from 'react'
import { Alert } from './alert'

export const Loading = ({ what = 'data' }: { what?: string }) => <p className="p-6 text-muted" role="status">Loading {what}…</p>
export const ErrorState = ({ what = 'data' }: { what?: string }) => <div className="p-6"><Alert>Could not load {what}. Check your connection and permissions.</Alert></div>
export function EmptyState({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="p-10 text-center">
      <p className="font-medium">{title}</p>
      {hint && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{hint}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  )
}
export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-semibold">{title}</h1><div className="flex items-center gap-2">{children}</div></div>
}
