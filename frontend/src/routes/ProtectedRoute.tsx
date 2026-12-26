import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { hasPermission, useAuth } from '@/stores/auth'

/** Redirects anonymous users to login; optionally requires a permission (UX only; server enforces too). */
export function ProtectedRoute({ permission }: { permission?: string }) {
  const { status, user } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <div className="grid min-h-screen place-items-center text-muted" role="status">Loading…</div>
  if (status !== 'authenticated') return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (permission && !hasPermission(user, permission)) return <Navigate to="/unauthorized" replace />
  return <Outlet />
}
