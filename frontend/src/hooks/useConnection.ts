import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useSyncExternalStore } from 'react'
import { ApiError } from '@/services/api'

const onlineSubscribe = (cb: () => void) => {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => { window.removeEventListener('online', cb); window.removeEventListener('offline', cb) }
}

/** Derived from the query cache: when data last arrived, and whether the server is currently unreachable. */
export function useConnection() {
  const qc = useQueryClient()
  const subscribe = useCallback((cb: () => void) => qc.getQueryCache().subscribe(() => queueMicrotask(cb)), [qc])
  const lastSync = useSyncExternalStore(subscribe, () => Math.max(0, ...qc.getQueryCache().getAll().map((q) => q.state.dataUpdatedAt)))
  const unreachable = useSyncExternalStore(subscribe, () =>
    qc.getQueryCache().getAll().some((q) => {
      const { error, errorUpdatedAt } = q.state
      const serverDown = !!error && (!(error instanceof ApiError) || error.status >= 502)
      return serverDown && errorUpdatedAt > lastSync
    }))
  const online = useSyncExternalStore(onlineSubscribe, () => navigator.onLine)
  return { lastSync, disconnected: !online || unreachable }
}
