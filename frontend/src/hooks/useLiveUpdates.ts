import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useAuth } from '@/stores/auth'

/**
 * WebSocket push from the backend. The token is sent as the first message (never in the URL).
 * On any event we invalidate queries; polling in the pages is the fallback if the socket is down.
 */
export function useLiveUpdates(enabled: boolean): boolean {
  const qc = useQueryClient()
  const [live, setLive] = useState(false)
  const loggedIn = useAuth((s) => s.status === 'authenticated')

  useEffect(() => {
    if (!enabled || !loggedIn) return
    let ws: WebSocket | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let attempt = 0
    let closed = false

    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws'
      ws = new WebSocket(`${proto}://${location.host}/api/v1/ws/alerts`)
      ws.onopen = () => ws?.send(JSON.stringify({ token: useAuth.getState().accessToken ?? '' }))
      ws.onmessage = (e) => {
        const msg = JSON.parse(String(e.data)) as { type: string }
        if (msg.type === 'ready') { setLive(true); attempt = 0; return }
        void qc.invalidateQueries({ queryKey: ['dashboard'] })
        void qc.invalidateQueries({ queryKey: ['alerts'] })
        void qc.invalidateQueries({ queryKey: ['devices'] })
        void qc.invalidateQueries({ queryKey: ['device'] })
      }
      ws.onclose = () => {
        setLive(false)
        if (!closed) timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempt++))
      }
    }
    connect()
    return () => { closed = true; clearTimeout(timer); ws?.close(); setLive(false) }
  }, [enabled, loggedIn, qc])

  return live
}
