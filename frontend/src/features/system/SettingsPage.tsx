import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Panel } from '@/components/ui/panel'
import { ErrorState, Loading, PageHeader } from '@/components/ui/states'
import { toast } from '@/components/ui/toast'
import { passwordSchema } from '@/features/auth/schemas'
import { api, ApiError } from '@/services/api'
import { useAuth } from '@/stores/auth'
import type { PlatformSettings } from '@/types/api'
import { fmtDate } from '@/utils/format'

function ChangePassword() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [problem, setProblem] = useState('')
  const save = useMutation({
    mutationFn: () => api('/auth/change-password', { method: 'POST', body: { current_password: current, new_password: next } }),
    // The server ends every session, so sign out here too; the route guard then shows the login page.
    onSuccess: () => { toast('Password changed. Please sign in again.'); useAuth.getState().clear() },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const check = passwordSchema.safeParse(next)
    if (!check.success) return setProblem(check.error.issues[0]?.message ?? 'Password is too weak.')
    if (next !== confirm) return setProblem('The two passwords do not match.')
    setProblem('')
    save.mutate()
  }
  const error = problem || (save.error ? (save.error instanceof ApiError ? save.error.message : 'Could not change the password.') : '')
  return (
    <Panel title="Change password" eyebrow="Signs you out everywhere">
      <form onSubmit={submit} className="max-w-sm space-y-3">
        <Field label="Current password" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        <Field label="New password" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
        <Field label="Confirm new password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Change password'}</Button>
      </form>
    </Panel>
  )
}

export function SettingsPage() {
  const user = useAuth((s) => s.user)
  const q = useQuery({ queryKey: ['settings'], queryFn: () => api<PlatformSettings>('/settings') })
  const list = (rows: [string, string | number][]) => <dl className="space-y-2.5 text-sm">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-border/60 pb-2"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
  const s = q.data
  return (
    <div className="space-y-4">
      <PageHeader title="Settings" subtitle="Your account and the current platform configuration." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Account">
          {list([['Name', user?.full_name ?? '—'], ['Email', user?.email ?? '—'], ['Organization', user?.organization_name ?? '—'], ['Role', user?.role?.replace('_', ' ') ?? '—'], ['Last sign-in', fmtDate(user?.last_login_at)]])}
        </Panel>
        <ChangePassword />
        <Panel title="Platform configuration" eyebrow="Read-only · set in backend/.env" className="lg:col-span-2">
          {q.isPending ? <Loading what="settings" /> : !s ? <ErrorState what="settings" onRetry={() => void q.refetch()} /> : (
            <div className="grid gap-x-10 md:grid-cols-2">
              {list([['Environment', s.environment], ['Device counts as online within', `${s.online_threshold_seconds} s`], ['Agent heartbeat', `${s.agent_heartbeat_seconds} s`], ['Agent metrics interval', `${s.agent_telemetry_seconds} s`], ['Telemetry kept for', `${s.telemetry_retention_days} days`], ['Repeat alerts merged within', `${s.alert_dedupe_minutes} min`]])}
              {list([['Reverse DNS lookup', s.domain_lookup ? 'On' : 'Off'], ['Minimum password length', s.password_min_length], ['Failed logins before lock', s.max_failed_logins], ['Lockout duration', `${s.lockout_minutes} min`], ['Access token lifetime', `${s.access_token_minutes} min`], ['E-mail delivery', s.email_configured ? 'Configured' : 'Not configured (links print to the console)']])}
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}
