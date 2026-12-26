import { lazy, Suspense } from 'react'
import { createBrowserRouter } from 'react-router-dom'
import { AlertsPage } from '@/features/alerts/AlertsPage'
import { AuditPage } from '@/features/audit/AuditPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { RequestAccessPage } from '@/features/auth/RequestAccessPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { DevicesPage } from '@/features/devices/DevicesPage'
import { NotFoundPage, UnauthorizedPage } from '@/features/ErrorPages'
import { UsbPage } from '@/features/usb/UsbPage'
import { UsersPage } from '@/features/users/UsersPage'
import { AppLayout } from '@/layouts/AppLayout'
import { ProtectedRoute } from './ProtectedRoute'

// Recharts is large: load the device page (the only chart page) on demand.
const DeviceDetailPage = lazy(() => import('@/features/devices/DeviceDetailPage').then((m) => ({ default: m.DeviceDetailPage })))

const guarded = (permission: string, path: string, element: React.ReactNode) => ({
  element: <ProtectedRoute permission={permission} />, children: [{ path, element }],
})

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/request-access', element: <RequestAccessPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/unauthorized', element: <UnauthorizedPage /> },
  {
    element: <ProtectedRoute />,
    children: [{
      element: <AppLayout />,
      children: [
        { path: '/', element: <DashboardPage /> },
        guarded('devices:read', '/devices', <DevicesPage />),
        guarded('devices:read', '/devices/:id', <Suspense fallback={<p className="p-6 text-muted" role="status">Loading…</p>}><DeviceDetailPage /></Suspense>),
        guarded('alerts:read', '/alerts', <AlertsPage />),
        guarded('devices:read', '/usb', <UsbPage />),
        guarded('users:read', '/users', <UsersPage />),
        guarded('audit:read', '/audit', <AuditPage />),
      ],
    }],
  },
  { path: '*', element: <NotFoundPage /> },
])
