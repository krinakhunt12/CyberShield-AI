import { useQuery } from '@tanstack/react-query'
import { api } from '@/services/api'
import { hasPermission, useAuth } from '@/stores/auth'
import type { Alert, DashboardSummary, Device, DomainReport, Page } from '@/types/api'

export function useSummary() {
  const enabled = useAuth((s) => hasPermission(s.user, 'alerts:read'))
  return useQuery({ queryKey: ['dashboard'], queryFn: () => api<DashboardSummary>('/dashboard/summary'), enabled, refetchInterval: 20_000 })
}

/** Up to 100 devices (the API page limit). `total` tells callers when the fleet is larger. */
export function useFleet() {
  const enabled = useAuth((s) => hasPermission(s.user, 'devices:read'))
  return useQuery({ queryKey: ['devices', 'dash'], queryFn: () => api<Page<Device>>('/devices?page_size=100'), enabled, refetchInterval: 15_000 })
}

/** The latest 100 alerts, used for breakdowns the summary endpoint does not provide. */
export function useAlertFeed() {
  const enabled = useAuth((s) => hasPermission(s.user, 'alerts:read'))
  return useQuery({ queryKey: ['alerts', 'feed'], queryFn: () => api<Page<Alert>>('/alerts?page_size=100&sort=-created_at'), enabled, refetchInterval: 20_000 })
}

export function useDomains(hours: number) {
  const enabled = useAuth((s) => hasPermission(s.user, 'devices:read'))
  return useQuery({ queryKey: ['dashboard', 'domains', hours], queryFn: () => api<DomainReport>(`/dashboard/domains?hours=${hours}`), enabled, refetchInterval: 30_000 })
}

export const isOpen = (a: Alert) => a.status === 'new' || a.status === 'acknowledged' || a.status === 'investigating'
