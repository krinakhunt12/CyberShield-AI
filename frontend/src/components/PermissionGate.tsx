import type { ReactNode } from 'react'
import { hasPermission, useAuth } from '@/stores/auth'

/** UX-only gating. The backend enforces every permission independently. */
export function PermissionGate({ permission, children }: { permission: string; children: ReactNode }) {
  const user = useAuth((s) => s.user)
  return hasPermission(user, permission) ? <>{children}</> : null
}
