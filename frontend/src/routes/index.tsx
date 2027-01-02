import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter } from 'react-router-dom'
import { AlertsPage } from '@/features/alerts/AlertsPage'
import { AuditPage } from '@/features/audit/AuditPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { RequestAccessPage } from '@/features/auth/RequestAccessPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { DevicesPage } from '@/features/devices/DevicesPage'
import { NotFoundPage, UnauthorizedPage } from '@/features/ErrorPages'
import { RouteError } from '@/features/RouteError'
import { UsbPage } from '@/features/usb/UsbPage'
import { UsersPage } from '@/features/users/UsersPage'
import { AppLayout } from '@/layouts/AppLayout'
import { ProtectedRoute } from './ProtectedRoute'

// Recharts is large: load the chart pages on demand.
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const IntelligencePage = lazy(() => import('@/features/intelligence/IntelligencePage').then((m) => ({ default: m.IntelligencePage })))
const NetworkPage = lazy(() => import('@/features/intelligence/NetworkPage').then((m) => ({ default: m.NetworkPage })))
const DeviceDetailPage = lazy(() => import('@/features/devices/DeviceDetailPage').then((m) => ({ default: m.DeviceDetailPage })))

const SettingsPage = lazy(() => import('@/features/system/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const HelpPage = lazy(() => import('@/features/system/HelpPage').then((m) => ({ default: m.HelpPage })))

const deferred = (node: ReactNode) => <Suspense fallback={<p className="p-6 text-muted" role="status">Loading…</p>}>{node}</Suspense>

const guarded = (permission: string, path: string, element: ReactNode) => ({
  element: <ProtectedRoute permission={permission} />, children: [{ path, element }],
})

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage />, errorElement: <RouteError /> },
  { path: '/request-access', element: <RequestAccessPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/unauthorized', element: <UnauthorizedPage /> },
  {
    element: <ProtectedRoute />,
    children: [{
      element: <AppLayout />,
      children: [{ errorElement: <RouteError />, children: [
        { path: '/', element: deferred(<DashboardPage />) },
        guarded('alerts:read', '/intelligence', deferred(<IntelligencePage />)),
        guarded('devices:read', '/network', deferred(<NetworkPage />)),
        guarded('devices:read', '/devices', <DevicesPage />),
        guarded('devices:read', '/devices/:id', deferred(<DeviceDetailPage />)),
        guarded('alerts:read', '/alerts', <AlertsPage />),
        guarded('devices:read', '/usb', <UsbPage />),
        guarded('users:read', '/users', <UsersPage />),
        guarded('audit:read', '/audit', <AuditPage />),
        { path: '/settings', element: deferred(<SettingsPage />) },
        { path: '/help', element: deferred(<HelpPage />) },
      ] }],
    }],
  },
  { path: '*', element: <NotFoundPage /> },
])
