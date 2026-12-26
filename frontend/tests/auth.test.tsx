import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LoginPage } from '@/features/auth/LoginPage'
import { passwordSchema, resetSchema } from '@/features/auth/schemas'
import { ProtectedRoute } from '@/routes/ProtectedRoute'
import { useAuth } from '@/stores/auth'
import type { User } from '@/types/api'

const user = (permissions: string[]): User => ({
  id: '1', organization_id: 'o', organization_name: 'Org', email: 'a@b.com', full_name: 'A B', status: 'active',
  role: 'employee', permissions, last_login_at: null, created_at: '2026-01-01T00:00:00Z',
})

beforeEach(() => useAuth.setState({ status: 'anonymous', user: null, accessToken: null }))
afterEach(() => vi.restoreAllMocks())

describe('password schema', () => {
  it('enforces length and character classes', () => {
    expect(passwordSchema.safeParse('short1!A').success).toBe(false)
    expect(passwordSchema.safeParse('alllowercaseletters').success).toBe(false)
    expect(passwordSchema.safeParse('Str0ng!Passphrase-42').success).toBe(true)
  })
  it('requires matching confirmation', () => {
    expect(resetSchema.safeParse({ password: 'Str0ng!Passphrase-42', confirm: 'different' }).success).toBe(false)
  })
})

describe('LoginPage', () => {
  it('validates inputs before calling the API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    render(<MemoryRouter><LoginPage /></MemoryRouter>)
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByText('Enter a valid email')).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('shows the server error and keeps the token out of storage', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'unauthorized', message: 'Invalid email or password.', request_id: 'r', details: [] } }), { status: 401 }),
    )
    render(<MemoryRouter><LoginPage /></MemoryRouter>)
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com')
    await userEvent.type(screen.getByLabelText('Password'), 'whatever')
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.')
    expect(localStorage.length + sessionStorage.length).toBe(0)
  })

  it('stores the session in memory only after successful login', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ access_token: 'tok', token_type: 'bearer', expires_in: 900, user: user([]) }), { status: 200 }),
    )
    render(<MemoryRouter><LoginPage /></MemoryRouter>)
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com')
    await userEvent.type(screen.getByLabelText('Password'), 'whatever')
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
    await waitFor(() => expect(useAuth.getState().accessToken).toBe('tok'))
    expect(localStorage.length + sessionStorage.length).toBe(0)
  })
})

describe('ProtectedRoute', () => {
  const app = (permission?: string) => (
    <MemoryRouter initialEntries={['/secret']}>
      <Routes>
        <Route path="/login" element={<p>login page</p>} />
        <Route path="/unauthorized" element={<p>denied page</p>} />
        <Route element={<ProtectedRoute {...(permission ? { permission } : {})} />}>
          <Route path="/secret" element={<p>secret content</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  )
  it('redirects anonymous users to login', () => {
    render(app())
    expect(screen.getByText('login page')).toBeInTheDocument()
  })
  it('redirects authenticated users lacking the permission', () => {
    useAuth.setState({ status: 'authenticated', user: user(['devices:read_own']), accessToken: 't' })
    render(app('users:read'))
    expect(screen.getByText('denied page')).toBeInTheDocument()
  })
  it('renders for permitted users', () => {
    useAuth.setState({ status: 'authenticated', user: user(['users:read']), accessToken: 't' })
    render(app('users:read'))
    expect(screen.getByText('secret content')).toBeInTheDocument()
  })
})
