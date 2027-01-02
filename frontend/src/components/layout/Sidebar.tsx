import { LogOut, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { Logo } from '@/components/Logo'
import { cn } from '@/lib/utils'
import { hasPermission, useAuth } from '@/stores/auth'
import { NAV_GROUPS } from './nav'

export const initials = (name: string | undefined) => (name ?? '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()

interface Props { collapsed: boolean; onToggle: () => void; mobileOpen: boolean; onMobileClose: () => void; openAlerts: number; onLogout: () => void }

export function Sidebar({ collapsed, onToggle, mobileOpen, onMobileClose, openAlerts, onLogout }: Props) {
  const user = useAuth((s) => s.user)
  const slim = collapsed && !mobileOpen
  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-30 bg-black/70 lg:hidden" onClick={onMobileClose} aria-hidden />}
      <aside className={cn(
        'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-border bg-sidebar transition-[width,transform,visibility] duration-200',
        slim ? 'w-[76px]' : 'w-64',
        mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full lg:visible lg:translate-x-0',
      )}>
        <div className={cn('flex h-16 shrink-0 items-center border-b border-border', slim ? 'justify-center' : 'justify-between px-4')}>
          <Logo size={36} compact={slim} />
          {mobileOpen && <button onClick={onMobileClose} aria-label="Close navigation" className="text-muted lg:hidden"><X size={18} /></button>}
        </div>
        <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto p-3">
          {NAV_GROUPS.map((group) => {
            const items = group.items.filter((n) => !n.permission || hasPermission(user, n.permission))
            if (!items.length) return null
            return (
              <div key={group.title}>
                <p className={cn('eyebrow mb-1.5 px-3', slim && 'sr-only')}>{group.title}</p>
                <ul className="space-y-0.5">
                  {items.map((n) => (
                    <li key={n.to}>
                      <NavLink to={n.to} end={n.to === '/'} onClick={onMobileClose} title={slim ? n.label : undefined} aria-label={slim ? n.label : undefined}
                        className={({ isActive }) => cn('relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors', slim && 'justify-center',
                          isActive ? 'bg-gradient-to-r from-violet/25 to-pink/10 text-fg before:absolute before:-left-3 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r before:bg-violet' : 'text-muted hover:bg-white/5 hover:text-fg')}>
                        <n.icon size={18} className="shrink-0" aria-hidden />
                        {!slim && <span className="truncate">{n.label}</span>}
                        {n.to === '/alerts' && openAlerts > 0 && (
                          <span className={cn('rounded-full bg-critical/20 px-1.5 text-[11px] font-semibold text-fg', slim ? 'absolute -right-0.5 -top-0.5' : 'ml-auto')}>
                            {openAlerts}<span className="sr-only"> open alerts</span>
                          </span>
                        )}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </nav>
        <div className="space-y-1 border-t border-border p-3">
          <div className={cn('flex items-center gap-3 px-1 py-1', slim && 'justify-center')}>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet to-pink text-xs font-semibold text-white">{initials(user?.full_name)}</span>
            {!slim && <span className="min-w-0 leading-tight"><span className="block truncate text-sm font-medium">{user?.full_name}</span><span className="block truncate text-xs capitalize text-faint">{user?.role?.replace('_', ' ')}</span></span>}
          </div>
          <button onClick={onLogout} title="Sign out" className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted hover:bg-white/5 hover:text-fg', slim && 'justify-center')}>
            <LogOut size={18} aria-hidden /><span className={cn(slim && 'sr-only')}>Sign out</span>
          </button>
          <button onClick={onToggle} aria-expanded={!collapsed} className={cn('hidden w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-faint hover:bg-white/5 hover:text-fg lg:flex', slim && 'justify-center')}>
            {collapsed ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}
            <span className={cn(slim && 'sr-only')}>{collapsed ? 'Expand sidebar' : 'Collapse'}</span>
          </button>
        </div>
      </aside>
    </>
  )
}
