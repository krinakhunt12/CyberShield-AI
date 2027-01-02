import { useQuery } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { SeverityBadge, SyntheticBadge } from '@/components/ui/badges'
import { api } from '@/services/api'
import { hasPermission, useAuth } from '@/stores/auth'
import type { Alert, Page } from '@/types/api'
import { timeAgo } from '@/utils/format'

/** Notifications are the unacknowledged ("new") alerts; acknowledging one clears it here. */
export function Notifications() {
  const allowed = useAuth((s) => hasPermission(s.user, 'alerts:read'))
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const q = useQuery({ queryKey: ['alerts', 'notifications'], queryFn: () => api<Page<Alert>>('/alerts?status=new&page_size=8'), enabled: allowed, refetchInterval: 20_000 })
  useEffect(() => {
    if (!open) return
    const onDown = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !wrap.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onDown)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onDown) }
  }, [open])
  if (!allowed) return null
  const items = q.data?.items ?? []
  const total = q.data?.total ?? 0

  return (
    <div className="relative" ref={wrap}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Notifications: ${total} unacknowledged`} className="relative grid size-9 place-items-center rounded-full border border-border text-muted hover:text-fg">
        <Bell size={16} aria-hidden />
        {total > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-critical px-1 text-[10px] font-semibold text-white" aria-hidden>{total > 99 ? '99+' : total}</span>}
      </button>
      {open && (
        <div className="glass enter fixed inset-x-3 top-16 z-50 bg-card p-2 sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-80">
          <p className="eyebrow px-3 py-2">Unacknowledged alerts · {total}</p>
          <ul className="max-h-80 overflow-y-auto">
            {items.map((a) => (
              <li key={a.id}>
                <Link to={`/alerts?open=${a.id}`} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-white/5">
                  <span className="block truncate text-sm">{a.title}</span>
                  <span className="mt-1 flex items-center gap-2 text-xs text-faint"><SeverityBadge severity={a.severity} />{a.device_hostname ?? '—'} · {timeAgo(a.created_at)} {a.is_synthetic && <SyntheticBadge />}</span>
                </Link>
              </li>
            ))}
          </ul>
          {items.length === 0 && <p className="px-3 py-4 text-sm text-muted">{q.isError ? 'Could not load notifications.' : 'You are all caught up.'}</p>}
          <Link to="/alerts?status=new" onClick={() => setOpen(false)} className="block border-t border-border px-3 pt-2 text-center text-sm text-electric hover:underline">Open Threat Center</Link>
        </div>
      )}
    </div>
  )
}
