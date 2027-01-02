import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Sidebar } from '@/components/layout/Sidebar'
import { Overlay } from '@/components/ui/overlay'
import { AlertsPage } from '@/features/alerts/AlertsPage'
import { useAuth } from '@/stores/auth'
import type { User } from '@/types/api'

const user = (permissions: string[]): User => ({
  id: 'u', organization_id: 'o', organization_name: 'Org', email: 'a@b.com', full_name: 'A B', status: 'active',
  role: 'security_admin', permissions, last_login_at: null, created_at: '2026-01-01T00:00:00Z',
})
afterEach(() => vi.restoreAllMocks())

describe('Sidebar', () => {
  it('only lists destinations the user may open', () => {
    useAuth.setState({ status: 'authenticated', user: user(['alerts:read']), accessToken: 't' })
    render(<MemoryRouter><Sidebar collapsed={false} onToggle={() => {}} mobileOpen={false} onMobileClose={() => {}} openAlerts={3} onLogout={() => {}} /></MemoryRouter>)
    expect(screen.getByRole('link', { name: /Security Alerts/ })).toHaveTextContent('3')
    expect(screen.queryByRole('link', { name: /Devices/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Audit Logs/ })).not.toBeInTheDocument()
  })
})

describe('Overlay', () => {
  it('keeps focus in an input when the parent re-renders', async () => {
    function Host() {
      const [text, setText] = useState('')
      return <Overlay open onClose={() => {}} title="Dialog"><input aria-label="Note" value={text} onChange={(e) => setText(e.target.value)} /></Overlay>
    }
    render(<Host />)
    await userEvent.type(screen.getByLabelText('Note'), 'hello')
    expect(screen.getByLabelText('Note')).toHaveValue('hello')
  })
})

describe('AlertsPage', () => {
  it('applies filters preset in the link', () => {
    useAuth.setState({ status: 'authenticated', user: user(['alerts:read']), accessToken: 't' })
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ items: [], total: 0, page: 1, page_size: 15 })))
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/alerts?severity=critical&status=all']}><AlertsPage /></MemoryRouter></QueryClientProvider>)
    const urls = spy.mock.calls.map((c) => String(c[0]))
    expect(urls.some((u) => u.includes('page_size=15') && u.includes('severity=critical') && !u.includes('status='))).toBe(true)
  })
})
