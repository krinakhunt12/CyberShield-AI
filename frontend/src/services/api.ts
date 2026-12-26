import { useAuth } from '@/stores/auth'
import type { ApiErrorBody, TokenResponse } from '@/types/api'

const BASE = import.meta.env.VITE_API_BASE ?? '/api/v1'
const CSRF = { 'X-Requested-With': 'CyberShield-Web' }

export class ApiError extends Error {
  status: number
  code: string
  details: { field: string; message: string }[]
  constructor(status: number, code: string, message: string, details: { field: string; message: string }[] = []) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  auth?: boolean
  csrf?: boolean
  retry?: boolean
}

let refreshing: Promise<boolean> | null = null

/** Single-flight refresh: concurrent 401s share one rotation (rotating tokens must not be raced). */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include', headers: CSRF })
      if (!res.ok) return false
      const data = (await res.json()) as TokenResponse
      useAuth.getState().setSession(data.user, data.access_token)
      return true
    } catch {
      return false
    } finally {
      setTimeout(() => (refreshing = null), 0)
    }
  })()
  return refreshing
}

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const { method = 'GET', body, auth = true, csrf = false, retry = true } = opts
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (csrf) Object.assign(headers, CSRF)
  const token = useAuth.getState().accessToken
  if (auth && token) headers.Authorization = `Bearer ${token}`

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  if (res.status === 401 && auth && retry) {
    if (await refreshSession()) return api<T>(path, { ...opts, retry: false })
    useAuth.getState().clear()
  }
  if (!res.ok) {
    let parsed: ApiErrorBody | null = null
    try {
      parsed = (await res.json()) as ApiErrorBody
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(res.status, parsed?.error.code ?? 'http_error', parsed?.error.message ?? 'Request failed.', parsed?.error.details)
  }
  return (res.status === 204 ? undefined : await res.json()) as T
}
