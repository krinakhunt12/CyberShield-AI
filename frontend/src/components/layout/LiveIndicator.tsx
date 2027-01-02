import { cn } from '@/lib/utils'

export type LiveState = 'live' | 'polling' | 'disconnected'
const STATES = {
  live: { text: 'Live', dot: 'bg-success pulse-dot shadow-[0_0_8px_#22c55e]', title: 'Receiving real-time alerts over WebSocket' },
  polling: { text: 'Polling', dot: 'bg-amber', title: 'WebSocket not connected; pages refresh by polling' },
  disconnected: { text: 'Disconnected', dot: 'bg-critical', title: 'The server cannot be reached; data shown may be stale' },
}

export function LiveIndicator({ state }: { state: LiveState }) {
  const s = STATES[state]
  return (
    <span role="status" aria-live="polite" title={s.title} className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-border bg-white/5 px-3 py-1 text-xs font-medium">
      <span className={cn('size-2 rounded-full', s.dot)} aria-hidden />{s.text}
    </span>
  )
}
