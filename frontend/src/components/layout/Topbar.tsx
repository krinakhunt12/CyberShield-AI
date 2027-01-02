import { LogOut, Menu } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useConnection } from '@/hooks/useConnection'
import { useAuth } from '@/stores/auth'
import { Breadcrumbs } from './Breadcrumbs'
import { GlobalSearch } from './GlobalSearch'
import { LiveIndicator, type LiveState } from './LiveIndicator'
import { Notifications } from './Notifications'
import { initials } from './Sidebar'

export function Topbar({ live, onMenu, onLogout }: { live: LiveState | null; onMenu: () => void; onLogout: () => void }) {
  const user = useAuth((s) => s.user)
  const { lastSync } = useConnection()
  const { pathname } = useLocation() // remounting on navigation closes the notification panel
  const [menu, setMenu] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menu) return
    const onDown = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !wrap.current?.contains(e.target as Node)) setMenu(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onDown)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onDown) }
  }, [menu])

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-bg/75 px-4 backdrop-blur-xl sm:px-6">
      <button onClick={onMenu} aria-label="Open navigation" className="text-muted lg:hidden"><Menu size={20} /></button>
      <div className="hidden max-w-80 shrink-0 md:block lg:min-w-56"><Breadcrumbs /></div>
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-3">
        {live && <LiveIndicator state={live} />}
        {lastSync > 0 && <span className="hidden whitespace-nowrap text-xs text-faint xl:block">Synced {new Date(lastSync).toLocaleTimeString()}</span>}
        <Notifications key={pathname} />
        <div className="relative" ref={wrap}>
          <button onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-label="Account menu" className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-violet to-pink text-xs font-semibold text-white">{initials(user?.full_name)}</button>
          {menu && (
            <div className="glass enter absolute right-0 top-11 w-64 bg-card p-2 text-sm">
              <div className="border-b border-border px-3 py-2">
                <div className="truncate font-medium">{user?.full_name}</div>
                <div className="truncate text-xs text-muted">{user?.email}</div>
                <div className="truncate text-xs text-faint">{user?.organization_name} · <span className="capitalize">{user?.role?.replace('_', ' ')}</span></div>
              </div>
              <button onClick={onLogout} className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-muted hover:bg-white/5 hover:text-fg"><LogOut size={15} aria-hidden /> Log out</button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
