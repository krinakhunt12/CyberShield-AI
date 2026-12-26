import { Bell, LayoutDashboard, LogOut, Monitor, ScrollText, ShieldAlert, Usb, Users } from 'lucide-react'
import type { ComponentType } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Logo } from '@/components/Logo'
import { logout } from '@/features/auth/authService'
import { useLiveUpdates } from '@/hooks/useLiveUpdates'
import { cn } from '@/lib/utils'
import { hasPermission, useAuth } from '@/stores/auth'

const NAV: { to: string; label: string; icon: ComponentType<{ size?: number }>; permission?: string; end?: boolean }[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/devices', label: 'Devices', icon: Monitor, permission: 'devices:read' },
  { to: '/alerts', label: 'Threats', icon: ShieldAlert, permission: 'alerts:read' },
  { to: '/usb', label: 'USB', icon: Usb, permission: 'devices:read' },
  { to: '/users', label: 'Users', icon: Users, permission: 'users:read' },
  { to: '/audit', label: 'Audit', icon: ScrollText, permission: 'audit:read' },
]

const pill = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm transition-colors',
    isActive ? 'bg-gradient-to-r from-violet/70 to-pink/40 text-white shadow-[0_0_24px_-6px_#8b5cf6]' : 'text-muted hover:text-fg',
  )

export function AppLayout() {
  const user = useAuth((s) => s.user)
  const navigate = useNavigate()
  const canWatch = hasPermission(user, 'alerts:read') || hasPermission(user, 'devices:read')
  const live = useLiveUpdates(canWatch)
  const initials = (user?.full_name ?? '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()
  const onLogout = async () => { await logout(); navigate('/login', { replace: true }) }

  return (
    <div className="mx-auto max-w-[1500px] p-3 sm:p-5">
      <div className="rounded-[2rem] border border-border bg-black/60 p-4 shadow-2xl backdrop-blur sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Logo />
          <nav aria-label="Main" className="order-last flex w-full gap-1 overflow-x-auto rounded-2xl border border-border bg-card-2 p-1.5 lg:order-none lg:w-auto">
            {NAV.filter((n) => !n.permission || hasPermission(user, n.permission)).map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={pill}><n.icon size={16} aria-hidden /> {n.label}</NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            {canWatch && (
              <span className="flex items-center gap-2 text-xs text-muted" role="status" aria-live="polite" title={live ? 'Receiving real-time alerts' : 'Reconnecting; pages refresh by polling'}>
                <span className={cn('size-2 rounded-full', live ? 'bg-success shadow-[0_0_8px_#22c55e]' : 'bg-amber')} aria-hidden />{live ? 'Live' : 'Polling'}
              </span>
            )}
            <button className="grid size-10 place-items-center rounded-full border border-border bg-card-2 text-muted" aria-label="Notifications (coming soon)" disabled><Bell size={16} /></button>
            <button onClick={onLogout} className="grid size-10 place-items-center rounded-full border border-border bg-card-2 text-muted hover:text-fg" aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
            <div className="grid size-11 place-items-center rounded-full bg-gradient-to-br from-violet to-pink text-sm font-semibold" title={`${user?.full_name} (${user?.role?.replace('_', ' ')})`}>{initials}</div>
          </div>
        </header>
        <main className="mt-6"><Outlet /></main>
      </div>
    </div>
  )
}
