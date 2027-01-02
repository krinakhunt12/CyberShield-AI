import { useQuery } from '@tanstack/react-query'
import { Monitor, Search, ShieldAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { SeverityBadge, SyntheticBadge } from '@/components/ui/badges'
import { api } from '@/services/api'
import { hasPermission, useAuth } from '@/stores/auth'
import type { Alert, Device, Page } from '@/types/api'

/** Searches hostnames and alert titles/descriptions through the existing list endpoints. */
export function GlobalSearch() {
  const user = useAuth((s) => s.user)
  const canDevices = hasPermission(user, 'devices:read')
  const canAlerts = hasPermission(user, 'alerts:read')
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  useEffect(() => { const t = setTimeout(() => setTerm(text.trim()), 250); return () => clearTimeout(t) }, [text])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus() } }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const ready = term.length >= 2
  const devices = useQuery({ queryKey: ['devices', 'search', term], queryFn: () => api<Page<Device>>(`/devices?page_size=5&q=${encodeURIComponent(term)}`), enabled: ready && canDevices })
  const alerts = useQuery({ queryKey: ['alerts', 'search', term], queryFn: () => api<Page<Alert>>(`/alerts?page_size=5&q=${encodeURIComponent(term)}`), enabled: ready && canAlerts })
  if (!canDevices && !canAlerts) return <span className="flex-1" />

  const go = (to: string) => { setOpen(false); setText(''); input.current?.blur(); navigate(to) }
  const found = devices.data?.items ?? [], hits = alerts.data?.items ?? []
  const busy = devices.isFetching || alerts.isFetching
  const row = 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-white/5'

  return (
    <div className="relative min-w-0 max-w-md flex-1" role="search"
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
      onKeyDown={(e) => { if (e.key === 'Escape') { setOpen(false); input.current?.blur() } }}>
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
      <input ref={input} value={text} onChange={(e) => { setText(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} placeholder="Search devices and alerts" aria-label="Global search" className="control w-full pl-9 pr-14" />
      <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-border px-1.5 text-[10px] text-faint sm:block">Ctrl K</kbd>
      {open && ready && (
        <div className="glass enter absolute inset-x-0 top-11 z-50 max-h-96 min-w-72 overflow-y-auto bg-card p-2">
          {found.length > 0 && <p className="eyebrow px-3 py-1">Devices</p>}
          {found.map((d) => <button key={d.id} onClick={() => go(`/devices/${d.id}`)} className={row}><Monitor size={15} className="text-faint" aria-hidden /><span className="flex-1 truncate">{d.hostname}</span>{d.is_synthetic && <SyntheticBadge />}</button>)}
          {hits.length > 0 && <p className="eyebrow px-3 py-1">Alerts</p>}
          {hits.map((a) => <button key={a.id} onClick={() => go(`/alerts?open=${a.id}`)} className={row}><ShieldAlert size={15} className="text-faint" aria-hidden /><span className="flex-1 truncate">{a.title}</span><SeverityBadge severity={a.severity} /></button>)}
          {!found.length && !hits.length && <p className="px-3 py-3 text-sm text-muted" role="status">{busy ? 'Searching…' : devices.isError || alerts.isError ? 'Search failed.' : 'No matches.'}</p>}
        </div>
      )}
    </div>
  )
}
