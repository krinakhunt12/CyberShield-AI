import { create } from 'zustand'
import type { User } from '@/types/api'

/**
 * Auth state. The access token lives ONLY in memory (never localStorage/sessionStorage),
 * so an XSS payload cannot read a persisted credential. The refresh token is an HttpOnly cookie.
 */
interface AuthState {
  status: 'loading' | 'authenticated' | 'anonymous'
  user: User | null
  accessToken: string | null
  setSession: (user: User, accessToken: string) => void
  clear: () => void
}

export const useAuth = create<AuthState>((set) => ({
  status: 'loading',
  user: null,
  accessToken: null,
  setSession: (user, accessToken) => set({ status: 'authenticated', user, accessToken }),
  clear: () => set({ status: 'anonymous', user: null, accessToken: null }),
}))

export const hasPermission = (user: User | null, code: string) => !!user?.permissions.includes(code)
