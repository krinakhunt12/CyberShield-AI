import { useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import { Toaster } from '@/components/ui/toast'
import { logout } from '@/features/auth/authService'
import { useSummary } from '@/features/dashboard/data'
import { useConnection } from '@/hooks/useConnection'
import { useLiveUpdates } from '@/hooks/useLiveUpdates'
import { cn } from '@/lib/utils'
import { hasPermission, useAuth } from '@/stores/auth'

const COLLAPSE_KEY = 'cs.sidebar.collapsed' // UI preference only; never anything sensitive.

export function AppLayout() {
  const user = useAuth((s) => s.user)
  const navigate = useNavigate()
  const canWatch = hasPermission(user, 'alerts:read') || hasPermission(user, 'devices:read')
  const socket = useLiveUpdates(canWatch)
  const { disconnected } = useConnection()
  const summary = useSummary()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const [mobileOpen, setMobileOpen] = useState(false)
  const toggle = () => setCollapsed((c) => { localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1'); return !c })
  const onLogout = async () => { await logout(); navigate('/login', { replace: true }) }

  return (
    <div className="min-h-screen">
      <Toaster />
      <a href="#main" className="sr-only z-50 rounded-lg bg-violet px-3 py-2 text-sm text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <Sidebar collapsed={collapsed} onToggle={toggle} mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} openAlerts={summary.data?.alerts.open ?? 0} onLogout={onLogout} />
      <div className={cn('transition-[padding] duration-200', collapsed ? 'lg:pl-[76px]' : 'lg:pl-64')}>
        <Topbar live={canWatch ? (disconnected ? 'disconnected' : socket ? 'live' : 'polling') : null} onMenu={() => setMobileOpen(true)} onLogout={onLogout} />
        <main id="main" className="mx-auto max-w-[1600px] p-4 sm:p-6"><Outlet /></main>
      </div>
    </div>
  )
}
