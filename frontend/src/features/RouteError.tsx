import { TriangleAlert } from 'lucide-react'
import { Link, useRouteError } from 'react-router-dom'

/** Shown when a page crashes or its code fails to load. Keeps a way back instead of a blank screen. */
export function RouteError() {
  const error = useRouteError()
  return (
    <div role="alert" className="glass enter mx-auto mt-10 max-w-lg p-8 text-center">
      <TriangleAlert size={32} className="mx-auto text-amber" aria-hidden />
      <h1 className="mt-3 text-xl font-semibold">This page could not be shown</h1>
      <p className="mt-2 text-sm text-muted">{error instanceof Error ? error.message : 'Something went wrong.'}</p>
      <div className="mt-5 flex justify-center gap-3">
        <Link to="/" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white">Return to dashboard</Link>
        <button onClick={() => window.location.reload()} className="rounded-lg border border-border px-4 py-2 text-sm">Reload</button>
      </div>
    </div>
  )
}
