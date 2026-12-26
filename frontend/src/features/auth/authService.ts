import { api, refreshSession } from '@/services/api'
import { useAuth } from '@/stores/auth'
import type { TokenResponse } from '@/types/api'

export async function login(email: string, password: string): Promise<void> {
  const data = await api<TokenResponse>('/auth/login', { method: 'POST', body: { email, password }, auth: false })
  useAuth.getState().setSession(data.user, data.access_token)
}

export async function logout(): Promise<void> {
  try {
    await api('/auth/logout', { method: 'POST', csrf: true, auth: false })
  } finally {
    useAuth.getState().clear()
  }
}

/** Called once on app start: silently restore the session from the HttpOnly refresh cookie. */
export async function restoreSession(): Promise<void> {
  if (!(await refreshSession())) useAuth.getState().clear()
}

export const registerRequest = (b: { email: string; full_name: string; password: string; organization_code: string }) =>
  api<{ message: string }>('/auth/register-request', { method: 'POST', body: b, auth: false })

export const forgotPassword = (email: string) =>
  api<{ message: string }>('/auth/forgot-password', { method: 'POST', body: { email }, auth: false })

export const resetPassword = (token: string, new_password: string) =>
  api<{ message: string }>('/auth/reset-password', { method: 'POST', body: { token, new_password }, auth: false })
